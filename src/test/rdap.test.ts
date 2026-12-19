import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  normalizeDomain,
  onRequestGet,
  parseRdapBootstrap,
  parseRdapPayload,
  queryRdap,
  RDAP_BOOTSTRAP_URL,
  RDAP_CACHE_TTL_MS,
  RDAP_TIMEOUT_MS,
  RDAP_USER_AGENT,
  resetRdapCacheForTests,
  safeRdapUrl,
} from '../../functions/api/rdap';
import { lookupRdap, RDAP_TIMEOUT_MS as CLIENT_TIMEOUT_MS } from '../lib/rdap';

const BOOTSTRAP = {
  services: [
    [['com', 'net'], ['https://rdap.verisign.com/com/v1/']],
    [['xyz'], ['https://rdap.centralnic.com/xyz/']],
  ],
};

function jsonResponse(payload: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
    headers: new Headers(),
  } as Response;
}

function redirectResponse(location: string, status = 302): Response {
  return {
    ok: false,
    status,
    json: async () => ({}),
    headers: new Headers({ location }),
  } as Response;
}

function bootstrapFetcher(
  domainPayload: unknown = { events: [{ eventAction: 'registration', eventDate: '2026-12-15T00:00:00Z' }] },
  overrides: { bootstrap?: Response; domain?: () => Promise<Response> } = {},
) {
  return vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
    const url = String(input);
    if (url === RDAP_BOOTSTRAP_URL) return overrides.bootstrap ?? jsonResponse(BOOTSTRAP);
    if (overrides.domain) return overrides.domain();
    return jsonResponse(domainPayload);
  });
}

beforeEach(() => {
  resetRdapCacheForTests();
});

afterEach(() => {
  vi.useRealTimers();
  resetRdapCacheForTests();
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

  it('parses the IANA bootstrap file and rejects private/non-https service URLs', () => {
    const map = parseRdapBootstrap(BOOTSTRAP);
    expect(map?.get('com')).toBe('https://rdap.verisign.com/com/v1/');
    expect(map?.get('net')).toBe('https://rdap.verisign.com/com/v1/');
    expect(map?.get('xyz')).toBe('https://rdap.centralnic.com/xyz/');
    expect(map?.get('pk')).toBeUndefined();
    expect(
      parseRdapBootstrap({
        services: [
          [['evil'], ['http://127.0.0.1/rdap/', 'https://localhost/rdap/', 'https://10.0.0.5/rdap/']],
          [['ok'], ['http://insecure.example/']],
        ],
      }),
    ).toBeNull();
    expect(safeRdapUrl('https://rdap.verisign.com/com/v1/')).toBe('https://rdap.verisign.com/com/v1/');
    expect(safeRdapUrl('http://rdap.verisign.com/com/v1/')).toBeNull();
    expect(safeRdapUrl('https://127.0.0.1/rdap')).toBeNull();
    expect(safeRdapUrl('https://192.168.1.5/rdap')).toBeNull();
    expect(safeRdapUrl('https://[::1]/rdap')).toBeNull();
    expect(safeRdapUrl('https://user:pass@rdap.example/')).toBeNull();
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

  it('uses the IANA bootstrap TLD service directly with fixed User-Agent, manual redirects and 4000 ms timeout', async () => {
    const fetcher = bootstrapFetcher();
    const result = await queryRdap('fresh.com', {
      fetcher: fetcher as unknown as typeof fetch,
      now: Date.parse('2026-12-18T00:00:00Z'),
    });
    expect(RDAP_TIMEOUT_MS).toBe(4000);
    expect(RDAP_CACHE_TTL_MS).toBe(600_000);
    expect(fetcher).toHaveBeenCalledTimes(2);
    const [bootstrapUrl, bootstrapInit] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(bootstrapUrl).toBe(RDAP_BOOTSTRAP_URL);
    expect(bootstrapInit.redirect).toBe('manual');
    expect(bootstrapInit.signal).toBeInstanceOf(AbortSignal);
    const [domainUrl, domainInit] = fetcher.mock.calls[1] as unknown as [string, RequestInit];
    expect(domainUrl).toBe('https://rdap.verisign.com/com/v1/domain/fresh.com');
    expect(domainInit.redirect).toBe('manual');
    expect(domainInit.signal).toBeInstanceOf(AbortSignal);
    expect((domainInit.headers as Record<string, string>)['user-agent']).toBe(RDAP_USER_AGENT);
    expect(result).toEqual({
      status: 'ok',
      ageDays: 3,
      registeredAt: '2026-12-15T00:00:00Z',
    });
  });

  it('returns unavailable for TLDs with no IANA RDAP service (for example .pk)', async () => {
    const fetcher = bootstrapFetcher();
    const result = await queryRdap('example.pk', { fetcher: fetcher as unknown as typeof fetch });
    expect(result).toEqual({ status: 'unavailable', error: 'No RDAP service for .pk' });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('caches bootstrap and successful answers for 10 minutes', async () => {
    const fetcher = bootstrapFetcher();
    const now = Date.parse('2026-12-18T00:00:00Z');
    await queryRdap('fresh.com', { fetcher: fetcher as unknown as typeof fetch, now });
    await queryRdap('fresh.com', { fetcher: fetcher as unknown as typeof fetch, now: now + 60_000 });
    expect(fetcher).toHaveBeenCalledTimes(2);

    resetRdapCacheForTests();
    await queryRdap('one.com', { fetcher: fetcher as unknown as typeof fetch, now });
    expect(fetcher).toHaveBeenCalledTimes(4);
    await queryRdap('two.com', { fetcher: fetcher as unknown as typeof fetch, now: now + 60_000 });
    expect(fetcher).toHaveBeenCalledTimes(5);
    await queryRdap('one.com', { fetcher: fetcher as unknown as typeof fetch, now: now + RDAP_CACHE_TTL_MS + 1 });
    expect(fetcher).toHaveBeenCalledTimes(7);
  });

  it('blocks redirects to private hosts', async () => {
    const fetcher = bootstrapFetcher(undefined, {
      domain: async () => redirectResponse('https://127.0.0.1/rdap/domain/fresh.com'),
    });
    const result = await queryRdap('fresh.com', { fetcher: fetcher as unknown as typeof fetch });
    expect(result).toEqual({ status: 'unavailable', error: 'RDAP redirect blocked' });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('maps 404 to not_available and upstream/network errors to unavailable', async () => {
    const notFound = await queryRdap('missing.com', {
      fetcher: bootstrapFetcher(undefined, { domain: async () => jsonResponse({}, 404) }) as unknown as typeof fetch,
    });
    expect(notFound).toMatchObject({ status: 'not_available' });

    const httpError = await queryRdap('broken.com', {
      fetcher: bootstrapFetcher(undefined, { domain: async () => jsonResponse({}, 503) }) as unknown as typeof fetch,
    });
    expect(httpError).toMatchObject({ status: 'unavailable' });

    const invalid = await queryRdap('broken2.com', {
      fetcher: bootstrapFetcher(undefined, {
        domain: async () =>
          ({
            ok: true,
            status: 200,
            headers: new Headers(),
            json: async () => {
              throw new Error('bad json');
            },
          }) as unknown as Response,
      }) as unknown as typeof fetch,
    });
    expect(invalid).toMatchObject({ status: 'unavailable' });

    resetRdapCacheForTests();
    const bootstrapError = await queryRdap('broken3.com', {
      fetcher: bootstrapFetcher(undefined, { bootstrap: jsonResponse({}, 503) }) as unknown as typeof fetch,
    });
    expect(bootstrapError).toMatchObject({ status: 'unavailable' });

    resetRdapCacheForTests();
    const invalidBootstrap = await queryRdap('broken4.com', {
      fetcher: bootstrapFetcher(undefined, { bootstrap: jsonResponse({ nope: true }) }) as unknown as typeof fetch,
    });
    expect(invalidBootstrap).toMatchObject({ status: 'unavailable' });

    resetRdapCacheForTests();
    const network = await queryRdap('broken5.com', {
      fetcher: (async () => {
        throw new Error('network down');
      }) as unknown as typeof fetch,
    });
    expect(network).toMatchObject({ status: 'unavailable' });
  });

  it('aborts a slow upstream after 4000 ms', async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input) === RDAP_BOOTSTRAP_URL) return Promise.resolve(jsonResponse(BOOTSTRAP));
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('The operation was aborted', 'AbortError'));
        });
      });
    });
    const pending = queryRdap('slow.com', {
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
    const fetchMock = bootstrapFetcher({ events: [] });
    vi.stubGlobal('fetch', fetchMock);
    try {
      const ok = await onRequestGet({
        request: new Request('https://mhzaly-phish.pages.dev/api/rdap?domain=Example.com'),
      });
      expect(ok.status).toBe(200);
      expect(ok.headers.get('content-type')).toContain('application/json');
      expect(await ok.json()).toMatchObject({ status: 'not_available' });

      const invalid = await onRequestGet({
        request: new Request('https://mhzaly-phish.pages.dev/api/rdap?domain=not%20a%20domain'),
      });
      expect(invalid.status).toBe(200);
      expect(await invalid.json()).toMatchObject({ status: 'not_available' });

      resetRdapCacheForTests();
      vi.stubGlobal('fetch', bootstrapFetcher(undefined, { domain: async () => jsonResponse({}, 500) }));
      const failed = await onRequestGet({
        request: new Request('https://mhzaly-phish.pages.dev/api/rdap?domain=fresh.com'),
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
