import type { DnsAnswer, DnsDomainResult, DnsRecordResult, DohProvider } from './types';
import { isBrowserOffline, OFFLINE_CHECK_UNAVAILABLE } from './offline';

export const DOH_TIMEOUT_MS = 4000;
export const MAX_DNS_DOMAINS = 3;
export const DNS_RECORD_TYPES = ['A', 'MX', 'TXT', '_dmarc TXT'] as const;

export const DOH_PROVIDERS: { name: DohProvider; label: string; url: string }[] = [
  { name: 'cloudflare', label: 'Cloudflare DoH', url: 'https://cloudflare-dns.com/dns-query' },
  { name: 'google', label: 'Google DoH', url: 'https://dns.google/resolve' },
];

export type DohQueryType = 'A' | 'MX' | 'TXT';

interface DohJson {
  Status?: unknown;
  Answer?: unknown;
}

function describeError(error: unknown, timeoutMs: number): string {
  if (error instanceof DOMException && error.name === 'AbortError') {
    return `timeout after ${timeoutMs} ms`;
  }
  if (error && typeof error === 'object' && 'name' in error) {
    const name = String((error as { name?: unknown }).name ?? '');
    if (name === 'AbortError' || name === 'TimeoutError') return `timeout after ${timeoutMs} ms`;
    const message = 'message' in error ? String((error as { message?: unknown }).message ?? '') : '';
    return message || name || 'network error';
  }
  return error instanceof Error && error.message ? error.message : 'network error';
}

function parseAnswers(raw: unknown): DnsAnswer[] {
  if (!Array.isArray(raw)) return [];
  const answers: DnsAnswer[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const data = (entry as { data?: unknown }).data;
    if (typeof data !== 'string') continue;
    const type = (entry as { type?: unknown }).type;
    const TTL = (entry as { TTL?: unknown }).TTL;
    answers.push({
      data,
      type: typeof type === 'number' ? type : undefined,
      TTL: typeof TTL === 'number' ? TTL : undefined,
    });
  }
  return answers;
}

export interface DohQueryOptions {
  fetcher?: typeof fetch;
  timeoutMs?: number;
  providers?: typeof DOH_PROVIDERS;
}

/**
 * Query one DNS record type over DNS-over-HTTPS (JSON API).
 * Tries Cloudflare first, then Google. Every network attempt gets its own
 * AbortController timeout of 4000 ms.
 *
 * - HTTP/JSON failure, SERVFAIL or timeout: try the fallback provider.
 * - NXDOMAIN from either provider: return it immediately (valid live answer).
 * - All providers fail: { status: 'unavailable' } and NO rule is allowed to guess.
 */
export async function dohQuery(
  name: string,
  type: DohQueryType,
  options: DohQueryOptions = {},
): Promise<DnsRecordResult> {
  if (isBrowserOffline()) {
    return { status: 'unavailable', answers: [], error: OFFLINE_CHECK_UNAVAILABLE };
  }
  const fetcher = options.fetcher ?? fetch;
  const timeoutMs = options.timeoutMs ?? DOH_TIMEOUT_MS;
  const providers = options.providers ?? DOH_PROVIDERS;
  const errors: string[] = [];

  for (const provider of providers) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const url = `${provider.url}?name=${encodeURIComponent(name)}&type=${encodeURIComponent(type)}`;
      const response = await fetcher(url, {
        method: 'GET',
        headers: { accept: 'application/dns-json' },
        signal: controller.signal,
        cache: 'no-store',
      });
      if (!response.ok) {
        errors.push(`${provider.name}: HTTP ${response.status}`);
        continue;
      }
      let data: DohJson;
      try {
        data = (await response.json()) as DohJson;
      } catch {
        errors.push(`${provider.name}: invalid JSON`);
        continue;
      }
      if (typeof data.Status !== 'number') {
        errors.push(`${provider.name}: missing DNS status`);
        continue;
      }
      if (data.Status === 3) {
        return { status: 'nxdomain', answers: [], provider: provider.name };
      }
      if (data.Status === 0) {
        const answers = parseAnswers(data.Answer).map((answer) => answer.data);
        return { status: 'ok', answers, provider: provider.name };
      }
      // SERVFAIL, REFUSED, etc.: not a trustworthy answer; try the next resolver.
      errors.push(`${provider.name}: DNS status ${data.Status}`);
    } catch (error) {
      errors.push(`${provider.name}: ${describeError(error, timeoutMs)}`);
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    status: 'unavailable',
    answers: [],
    error: errors.join('; ') || 'DoH request failed',
  };
}

export function skippedRecord(reason: string): DnsRecordResult {
  return { status: 'skipped', answers: [], error: reason };
}

/** Look up A, MX, TXT (SPF) and _dmarc TXT for one domain in parallel. */
export async function lookupDomainDns(
  domain: string,
  options: DohQueryOptions = {},
): Promise<DnsDomainResult> {
  const [a, mx, txt, dmarc] = await Promise.all([
    dohQuery(domain, 'A', options),
    dohQuery(domain, 'MX', options),
    dohQuery(domain, 'TXT', options),
    dohQuery(`_dmarc.${domain}`, 'TXT', options),
  ]);
  return { domain, a, mx, txt, dmarc };
}

export function hasSpfRecord(txt: DnsRecordResult): boolean {
  return txt.status === 'ok' && txt.answers.some((answer) => /v=spf1/i.test(answer));
}

export function hasDmarcRecord(dmarc: DnsRecordResult): boolean {
  return dmarc.status === 'ok' && dmarc.answers.some((answer) => /v=DMARC1/i.test(answer));
}

/** True when a query gave a definitive answer, including NXDOMAIN (no record). */
export function isDefinitive(record: DnsRecordResult): boolean {
  return record.status === 'ok' || record.status === 'nxdomain';
}

/** A record must exist for us to say a domain resolves. */
export function hasARecord(a: DnsRecordResult): boolean {
  if (a.status !== 'ok') return false;
  return a.answers.some((answer) => /^\d{1,3}(?:\.\d{1,3}){3}$/.test(answer) || /^[0-9a-f:]+$/i.test(answer));
}
