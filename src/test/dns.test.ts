import { describe, expect, it, vi } from 'vitest';
import {
  DOH_TIMEOUT_MS,
  dohQuery,
  hasARecord,
  hasDmarcRecord,
  hasSpfRecord,
  lookupDomainDns,
} from '../lib/dns';

function jsonResponse(data: unknown, ok = true, status = 200): Response {
  return {
    ok,
    status,
    json: async () => data,
  } as Response;
}

describe('DNS-over-HTTPS', () => {
  it('returns a real-looking NOERROR answer from Cloudflare', async () => {
    const fetcher = vi.fn(async () =>
      jsonResponse({ Status: 0, Answer: [{ name: 'example.com', type: 1, data: '93.184.216.34' }] }),
    );
    const result = await dohQuery('example.com', 'A', { fetcher: fetcher as typeof fetch });
    expect(result.status).toBe('ok');
    expect(result.provider).toBe('cloudflare');
    expect(result.answers).toEqual(['93.184.216.34']);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('returns NXDOMAIN immediately without calling the fallback', async () => {
    const fetcher = vi.fn(async () => jsonResponse({ Status: 3 }));
    const result = await dohQuery('does-not-exist.invalid', 'A', { fetcher: fetcher as typeof fetch });
    expect(result.status).toBe('nxdomain');
    expect(result.provider).toBe('cloudflare');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('falls back to Google when Cloudflare returns HTTP 503', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({}, false, 503))
      .mockResolvedValueOnce(
        jsonResponse({ Status: 0, Answer: [{ name: 'example.com', type: 1, data: '1.2.3.4' }] }),
      );
    const result = await dohQuery('example.com', 'A', { fetcher: fetcher as typeof fetch });
    expect(result.status).toBe('ok');
    expect(result.provider).toBe('google');
    expect(result.answers).toEqual(['1.2.3.4']);
  });

  it('falls back on SERVFAIL and invalid JSON', async () => {
    const servfail = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ Status: 2 }))
      .mockResolvedValueOnce(jsonResponse({ Status: 3 }));
    expect((await dohQuery('x.test', 'A', { fetcher: servfail as typeof fetch })).status).toBe(
      'nxdomain',
    );

    const invalidJson = {
      ok: true,
      status: 200,
      json: async () => {
        throw new Error('bad json');
      },
    } as unknown as Response;
    const bad = vi
      .fn()
      .mockResolvedValueOnce(invalidJson)
      .mockResolvedValueOnce(jsonResponse({ Status: 3 }));
    expect((await dohQuery('x.test', 'A', { fetcher: bad as typeof fetch })).status).toBe('nxdomain');
  });

  it('returns unavailable (never a guess) when both resolvers time out', async () => {
    const hanging = vi.fn((_url: string | URL | Request, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('The operation was aborted.', 'AbortError'));
        });
      });
    });
    const result = await dohQuery('slow.example', 'A', {
      fetcher: hanging as typeof fetch,
      timeoutMs: 25,
    });
    expect(result.status).toBe('unavailable');
    expect(result.answers).toEqual([]);
    expect(result.error).toContain('timeout');
    expect(hanging).toHaveBeenCalledTimes(2);
    expect(DOH_TIMEOUT_MS).toBe(4000);
  });

  it('returns unavailable on a network error and never invents an answer', async () => {
    const fetcher = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    const result = await dohQuery('example.com', 'A', { fetcher: fetcher as typeof fetch });
    expect(result.status).toBe('unavailable');
    expect(result.error).toContain('Failed to fetch');
  });

  it('queries A, MX, TXT and _dmarc in parallel for a domain', async () => {
    const calls: string[] = [];
    const fetcher = vi.fn(async (url: string | URL | Request) => {
      const href = String(url);
      calls.push(href);
      if (href.includes('type=MX')) return jsonResponse({ Status: 0, Answer: [] });
      if (href.includes('_dmarc.')) return jsonResponse({ Status: 3 });
      if (href.includes('type=TXT')) {
        return jsonResponse({ Status: 0, Answer: [{ data: '"v=spf1 -all"' }] });
      }
      return jsonResponse({ Status: 0, Answer: [{ data: '1.2.3.4' }] });
    });
    const dns = await lookupDomainDns('example.com', { fetcher: fetcher as typeof fetch });
    expect(calls).toHaveLength(4);
    expect(calls.some((url) => url.includes('_dmarc.example.com'))).toBe(true);
    expect(hasARecord(dns.a)).toBe(true);
    expect(hasSpfRecord(dns.txt)).toBe(true);
    expect(hasDmarcRecord(dns.dmarc)).toBe(false);
  });
});
