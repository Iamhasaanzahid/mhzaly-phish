import type { Indicator } from './types';

const SCHEME_RE = /\bhttps?:\/\//gi;
const DOMAIN_RE = /\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})\b/gi;
const IPV4_RE = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g;
const IPV6_RE = /\b(?:[0-9a-f]{0,4}:){2,7}[0-9a-f]{0,4}\b/gi;

/** Defang a scheme so it is never clickable: https:// → hxxps[:]// */
export function defangScheme(scheme: string): string {
  const lower = scheme.toLowerCase();
  if (lower === 'https://') return 'hxxps[:]//';
  if (lower === 'http://') return 'hxxp[:]//';
  return scheme;
}

/**
 * Defang URLs, domains and IPs in free text:
 * - http(s):// → hxxp(s)[:]//
 * - dots in domains and IPv4 → [.]
 * - colons in IPv6 → [:]
 * Keeps ordinary sentences (no domain-like tokens) untouched.
 */
export function defangText(input: string): string {
  if (!input) return '';
  let out = input.replace(SCHEME_RE, (scheme) => defangScheme(scheme));
  out = out.replace(IPV4_RE, (ip) => ip.replace(/\./g, '[.]'));
  out = out.replace(DOMAIN_RE, (domain) => domain.replace(/\./g, '[.]'));
  // IPv6 has no dots; run after URLs so `hxxps[:]//` is not re-processed.
  out = out.replace(IPV6_RE, (ip) => ip.replace(/:/g, '[:]'));
  return out;
}

/** Defang a single URL (scheme + host dots + path) for sharing. */
export function defangUrl(url: string): string {
  return defangText(url);
}

/** Defang one extracted indicator. Phone numbers and CNICs stay readable. */
export function defangIndicator(indicator: Pick<Indicator, 'type' | 'value'>): string {
  switch (indicator.type) {
    case 'url':
    case 'domain':
    case 'ip':
      return defangText(indicator.value);
    default:
      return indicator.value;
  }
}

/** Defanged, newline-separated list of indicators, ready to copy or share. */
export function defangIndicators(indicators: Pick<Indicator, 'type' | 'value'>[]): string {
  return indicators.map((indicator) => defangIndicator(indicator)).join('\n');
}
