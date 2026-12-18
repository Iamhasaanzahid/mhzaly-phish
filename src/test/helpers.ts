import type { AnalyzeOptions } from '../lib/analyze';
import type {
  DnsDomainResult,
  DnsRecordResult,
  RdapResult,
} from '../lib/types';

export function okRecord(answers: string[], provider: 'cloudflare' | 'google' = 'cloudflare'): DnsRecordResult {
  return { status: 'ok', answers, provider };
}

export function nxRecord(provider: 'cloudflare' | 'google' = 'cloudflare'): DnsRecordResult {
  return { status: 'nxdomain', answers: [], provider };
}

export function unavailableRecord(error = 'timeout after 4000 ms'): DnsRecordResult {
  return { status: 'unavailable', answers: [], error };
}

/** A benign, fully configured domain: resolves + mail auth present. */
export function resolvedDns(domain: string): DnsDomainResult {
  return {
    domain,
    a: okRecord(['93.184.216.34']),
    mx: okRecord([`10 mail.${domain}.`]),
    txt: okRecord(['"v=spf1 include:_spf.example.net ~all"']),
    dmarc: okRecord(['"v=DMARC1; p=reject"']),
  };
}

/** NXDOMAIN for every record type. */
export function nxdomainDns(domain: string): DnsDomainResult {
  return { domain, a: nxRecord(), mx: nxRecord(), txt: nxRecord(), dmarc: nxRecord() };
}

/** Resolves, but MX/SPF/DMARC are all absent. */
export function noMailAuthDns(domain: string): DnsDomainResult {
  return {
    domain,
    a: okRecord(['203.0.113.7'], 'google'),
    mx: okRecord([], 'google'),
    txt: okRecord([], 'google'),
    dmarc: nxRecord('google'),
  };
}

export function unavailableDns(domain: string): DnsDomainResult {
  return {
    domain,
    a: unavailableRecord(),
    mx: unavailableRecord(),
    txt: unavailableRecord(),
    dmarc: unavailableRecord(),
  };
}

export function rdapNotAvailable(domain: string): RdapResult {
  return { domain, status: 'not_available', error: 'RDAP not available for this TLD' };
}

export function rdapAge(domain: string, ageDays: number, registeredAt = '2026-12-10T00:00:00Z'): RdapResult {
  return { domain, status: 'ok', ageDays, registeredAt };
}

/**
 * Options for analyzeInput in tests. Defaults: every domain resolves with
 * valid mail auth and RDAP says "not available" — so only rule-specific
 * findings appear. Override per test. No real network call is ever made.
 */
export function mockOptions(
  overrides: Partial<AnalyzeOptions> & {
    dns?: Record<string, DnsDomainResult>;
    rdap?: Record<string, RdapResult>;
  } = {},
): AnalyzeOptions {
  const { dns = {}, rdap = {}, ...rest } = overrides;
  return {
    now: 1767225600000, // 2026-01-01T00:00:00Z, fixed for deterministic createdAt
    createdAt: '2026-01-01T00:00:00.000Z',
    id: 'mhz-test',
    lookupDomain: async (domain) => dns[domain] ?? resolvedDns(domain),
    lookupRdap: async (domain) => rdap[domain] ?? rdapNotAvailable(domain),
    ...rest,
  };
}
