import type { RdapResult } from './types';
import { isBrowserOffline, OFFLINE_CHECK_UNAVAILABLE } from './offline';

export const RDAP_TIMEOUT_MS = 4000;

interface RdapApiResponse {
  status?: unknown;
  ageDays?: unknown;
  registeredAt?: unknown;
  registrar?: unknown;
  error?: unknown;
}

/**
 * Ask our own Pages Function (/api/rdap) for registration data. The Function
 * resolves the domain's registry RDAP service via the IANA bootstrap list and
 * requests {base}domain/{domain} with a 4000 ms timeout (browsers cannot call
 * registry RDAP servers directly because of CORS). RDAP is best effort and
 * may be unavailable, for example for TLDs with no RDAP service.
 *
 * If the function is missing (local vite dev, static preview), the request
 * fails gracefully and no DOM-005 rule is allowed to fire.
 */
export async function lookupRdap(
  domain: string,
  options: { fetcher?: typeof fetch; timeoutMs?: number } = {},
): Promise<RdapResult> {
  if (isBrowserOffline()) {
    return { domain, status: 'unavailable', error: OFFLINE_CHECK_UNAVAILABLE };
  }
  const fetcher = options.fetcher ?? fetch;
  const timeoutMs = options.timeoutMs ?? RDAP_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetcher(`/api/rdap?domain=${encodeURIComponent(domain)}`, {
      headers: { accept: 'application/json' },
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!response.ok) {
      return { domain, status: 'unavailable', error: `RDAP service HTTP ${response.status}` };
    }
    let data: RdapApiResponse;
    try {
      data = (await response.json()) as RdapApiResponse;
    } catch {
      return { domain, status: 'unavailable', error: 'RDAP service returned invalid JSON' };
    }
    if (data.status === 'ok' && typeof data.ageDays === 'number' && Number.isFinite(data.ageDays)) {
      return {
        domain,
        status: 'ok',
        ageDays: Math.max(0, Math.floor(data.ageDays)),
        registeredAt: typeof data.registeredAt === 'string' ? data.registeredAt : undefined,
        registrar: typeof data.registrar === 'string' ? data.registrar : undefined,
      };
    }
    if (data.status === 'not_available') {
      return {
        domain,
        status: 'not_available',
        error: typeof data.error === 'string' ? data.error : undefined,
      };
    }
    return {
      domain,
      status: 'unavailable',
      error: typeof data.error === 'string' ? data.error : 'RDAP lookup failed',
    };
  } catch (error) {
    const isTimeout =
      error instanceof DOMException && error.name === 'AbortError'
        ? true
        : Boolean(error && typeof error === 'object' && 'name' in error && (error as { name?: string }).name === 'AbortError');
    return {
      domain,
      status: 'unavailable',
      error: isTimeout ? `RDAP timeout after ${timeoutMs} ms` : 'RDAP service unreachable',
    };
  } finally {
    clearTimeout(timer);
  }
}
