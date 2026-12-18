import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  normalizeDomain,
  onRequestGet,
  parseRdapPayload,
  queryRdap,
  RDAP_TIMEOUT_MS,
  RDAP_UPSTREAM,
} from '../../functions/api/rdap';
import { lookupRdap, RDAP_TIMEOUT_MS as CLIENT_TIMEOUT_MS } from '../lib/rdap';

function jsonResponse(payload: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
  } as Response;
}

afterEach(() => {
  vi.useRealTimers();
});

describe('Pages Function /api/rdap', () => {
  it('validates and normalises domains strictly', () => {
    expect(normalizeDomain('Example.COM.')).toBe('example.com');
    expect(normalizeDomain('xn--jazzcsh-q9a.example')).toBe('xn--jazzcsh-q9a.example');
    expect(normalizeDomain('a.b-c.com.pk')).toBe('a.b-c.com.pk');
    expect(normalizeDomain('localhost')).toBeNull();
    expect(normalizeDomain('../etc/passwd')).toBeNull();
    expect(normalizeDomain('evil.com/path')).toBeNull();
    expect(normalizeDomain('evil.com?x=1')).toBeNull();
    expect(normalizeDomain('http://evil.com')).toBeNull();
    expect(normalizeDomain('')).toBeNull();
    expect(normalizeDomain(null)).toBeNull();
    expect(normalizeDomain('a'.repeat(64) + '.com')).toBeNull();
  });

  it('parses registration events into ageDays and registrar', () => {
    const now = Date.parse('2026-12-18T00:00:00Z');
    const payload = {
      events: [
        { eventAction: 'last changed', eventDate: '2026-12-01T00:00:00Z' },
        { eventAction: 'registration', eventDate: '2026-12-10T00:00:00Z' },
      ],
      entities: [
        {
          roles: ['registrar'],
          vcardArray: ['vcard', [['version', {}, 'text', '4.0'], ['fn', {}, 'text', 'Example Registrar']]],
        },
      ],
    };
    const parsed = parseRdapPayload('fresh.example', payload, now);
    expect(parsed).toEqual({
      status: 'ok',
      ageDays: 8,
      registeredAt: '2026-12-10T00:00:00Z',
      registrar: 'Example Registrar',
    });
    expect(parseRdapPayload('x.example', { events: [] })).toMatchObject({ status: 'not_available' });
    expect(parseRdapPayload('x.example', { events: [{ eventAction: 'registration', eventDate: 'bad' }] })).toMatchObject({
      status: 'not_available',
    });
    expect(parseRdapPayload('x.example', null)).toMatchObject({ status: 'unavailable' });
  });

  it('queries rdap.org with a fixed endpoint, redirect follow and 4000 ms timeout', async () => {
    const fetcher = vi.fn(async () => jsonResponse({
      events: [{ eventAction: 'registration', eventDate: '2026-12-15T00:00:00Z' }],
    }));
    const result = await queryRdap('fresh.example', {
      fetcher: fetcher as unknown as typeof fetch,
      now: Date.parse('2026-12-18T00:00:00Z'),
    });
    expect(RDAP_TIMEOUT_MS).toBe(4000);
    expect(fetcher).toHaveBeenCalledTimes(1);
    const [calledUrl, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(calledUrl).toBe(`${RDAP_UPSTREAM}fresh.example`);
    expect(init.redirect).toBe('follow');
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(result).toEqual({
      status: 'ok',
      ageDays: 3,
      registeredAt: '2026-12-15T00:00:00Z',
    });
  });

  it('maps 404 to not_available and upstream/network errors to unavailable', async () => {
    const notFound = await queryRdap('missing.example', {
      fetcher: (async () => jsonResponse({}, 404)) as unknown as typeof fetch,
    });
    expect(notFound).toMatchObject({ status: 'not_available' });

    const httpError = await queryRdap('broken.example', {
      fetcher: (async () => jsonResponse({}, 503)) as unknown as typeof fetch,
    });
    expect(httpError).toMatchObject({ status: 'unavailable' });

    const invalid = await queryRdap('broken.example', {
      fetcher: (async () => ({
        ok: true,
        status: 200,
        json: async () => {
          throw new Error('bad json');
        },
      })) as unknown as typeof fetch,
    });
    expect(invalid).toMatchObject({ status: 'unavailable' });

    const network = await queryRdap('broken.example', {
      fetcher: (async () => {
        throw new Error('network down');
      }) as unknown as typeof fetch,
    });
    expect(network).toMatchObject({ status: 'unavailable' });
  });

  it('aborts a slow upstream after 4000 ms', async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn((_url: string, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('The operation was aborted', 'AbortError'));
        });
      });
    });
    const pending = queryRdap('slow.example', {
      fetcher: fetcher as unknown as typeof fetch,
    });
    await vi.advanceTimersByTimeAsync(RDAP_TIMEOUT_MS + 10);
    const result = await pending;
    expect(result).toEqual({
      status: 'unavailable',
      error: `RDAP timeout after ${RDAP_TIMEOUT_MS} ms`,
    });
  });

  it('handler returns 200 JSON for valid, invalid and upstream failure requests', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ events: [] }));
    vi.stubGlobal('fetch', fetchMock);
    try {
      const ok = await onRequestGet({
        request: new Request('https://mhzaly-phish.pages.dev/api/rdap?domain=Example.com'),
      });
      expect(ok.status).toBe(200);
      expect(ok.headers.get('content-type')).toContain('application/json');
      const okBody = await ok.json();
      expect(okBody).toMatchObject({ status: 'not_available' });

      const invalid = await onRequestGet({
        request: new Request('https://mhzaly-phish.pages.dev/api/rdap?domain=not%20a%20domain'),
      });
      expect(invalid.status).toBe(200);
      expect(await invalid.json()).toMatchObject({ status: 'not_available' });

      vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({}, 500)));
      const failed = await onRequestGet({
        request: new Request('https://mhzaly-phish.pages.dev/api/rdap?domain=fresh.example'),
      });
      expect(failed.status).toBe(200);
      expect(await failed.json()).toMatchObject({ status: 'unavailable' });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('browser RDAP client', () => {
  it('calls same-origin /api/rdap, maps responses and times out after 4000 ms', async () => {
    expect(CLIENT_TIMEOUT_MS).toBe(4000);
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      expect(String(input)).toBe('/api/rdap?domain=jazzcash-verify.xyz');
      return jsonResponse({
        status: 'ok',
        ageDays: 2,
        registeredAt: '2026-12-16T00:00:00Z',
        registrar: 'Test Registrar',
      });
    });
    const result = await lookupRdap('jazzcash-verify.xyz', {
      fetcher: fetcher as unknown as typeof fetch,
    });
    expect(result).toEqual({
      domain: 'jazzcash-verify.xyz',
      status: 'ok',
      ageDays: 2,
      registeredAt: '2026-12-16T00:00:00Z',
      registrar: 'Test Registrar',
    });

    const notAvailable = await lookupRdap('x.example', {
      fetcher: (async () => jsonResponse({ status: 'not_available', error: 'no record' })) as unknown as typeof fetch,
    });
    expect(notAvailable).toEqual({ domain: 'x.example', status: 'not_available', error: 'no record' });

    const badHttp = await lookupRdap('x.example', {
      fetcher: (async () => jsonResponse({}, 500)) as unknown as typeof fetch,
    });
    expect(badHttp).toMatchObject({ status: 'unavailable' });
  });

  it('client aborts after 4000 ms', async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn((_url: RequestInfo | URL, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('The operation was aborted', 'AbortError'));
        });
      });
    });
    const pending = lookupRdap('slow.example', { fetcher: fetcher as unknown as typeof fetch });
    await vi.advanceTimersByTimeAsync(CLIENT_TIMEOUT_MS + 10);
    const result = await pending;
    expect(result).toMatchObject({ status: 'unavailable' });
    expect(result.error).toContain('timeout');
  });
});
