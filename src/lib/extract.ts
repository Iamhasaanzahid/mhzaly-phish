import type {
  ExtractedCnic,
  ExtractedIp,
  ExtractedPhone,
  ExtractedUrl,
  Extraction,
  Indicator,
  InputKind,
} from './types';
import {
  isIpLiteral,
  isValidHostname,
  isValidIpv4,
  isValidIpv6,
  normalizeHost,
  parseUrlToken,
  stripIpBrackets,
} from './text';

interface Span {
  start: number;
  end: number;
}

/** Characters that usually belong to the sentence, not to a URL. */
const TRAILING_PUNCTUATION = /[.,;:!?'"»”’]$/;

/** Remove trailing sentence punctuation, keeping balanced closing brackets. */
function trimUrlTail(raw: string): string {
  let out = raw;
  for (;;) {
    const last = out[out.length - 1];
    if (!last) break;
    if (TRAILING_PUNCTUATION.test(last)) {
      out = out.slice(0, -1);
      continue;
    }
    if (last === ')' || last === ']' || last === '}') {
      const open = last === ')' ? '(' : last === ']' ? '[' : '{';
      const opens = out.split(open).length - 1;
      const closes = out.split(last).length - 1;
      if (closes > opens) {
        out = out.slice(0, -1);
        continue;
      }
    }
    break;
  }
  return out;
}

function overlaps(span: Span, spans: Span[]): boolean {
  return spans.some((other) => span.start < other.end && span.end > other.start);
}

/** Host as it was written in the raw token, before lowercasing. */
function rawHostOf(raw: string): string {
  const match =
    /^(?:[a-z][a-z0-9+.-]*:\/\/)?(?:[^/?#@\s]*@)?(\[[^\]]+\]|[^/?#:\s]+)/i.exec(raw.trim());
  return match?.[1] ?? raw.trim();
}

/** Per-file-extension exclusion: "receipt.pdf" is a file, not a domain. */
const FILE_EXTENSIONS = new Set([
  'pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico', 'doc', 'docx', 'xls',
  'xlsx', 'ppt', 'pptx', 'txt', 'rtf', 'zip', 'rar', '7z', 'tar', 'gz', 'apk', 'aab', 'exe',
  'msi', 'dmg', 'iso', 'mp3', 'wav', 'mp4', 'mov', 'avi', 'mkv', 'csv', 'json', 'xml',
  'html', 'htm', 'css', 'js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'php', 'asp', 'aspx', 'jsp',
  'log', 'ini', 'yml', 'yaml', 'toml', 'md', 'sh', 'bat', 'py', 'java', 'class', 'jar', 'tmp',
  'bak', 'sql', 'db', 'sqlite', 'lock', 'woff', 'woff2', 'ttf', 'eot', 'map',
]);

export function extractIndicators(text: string, kind: InputKind): Extraction {
  const urls: ExtractedUrl[] = [];
  const domains: string[] = [];
  const domainRaw: Record<string, string> = {};
  const domainPositions: Record<string, number> = {};
  const standaloneDomains: { raw: string; domain: string }[] = [];
  const ips: ExtractedIp[] = [];
  const phones: ExtractedPhone[] = [];
  const cnics: ExtractedCnic[] = [];
  const urlSpans: Span[] = [];
  const indicators: { start: number; indicator: Indicator }[] = [];
  const seenIndicators = new Set<string>();
  const seenDomains = new Set<string>();
  const seenPhones = new Set<string>();
  const seenCnics = new Set<string>();
  const seenIps = new Set<string>();

  const addIndicator = (start: number, indicator: Indicator): void => {
    const key = `${indicator.type}:${indicator.normalized.toLowerCase()}`;
    if (seenIndicators.has(key)) return;
    seenIndicators.add(key);
    indicators.push({ start, indicator });
  };

  const rememberDomain = (domain: string, rawHost: string, position: number): void => {
    if (!seenDomains.has(domain)) {
      seenDomains.add(domain);
      domains.push(domain);
      domainRaw[domain] = rawHost;
      domainPositions[domain] = position;
    }
  };

  const addUrl = (rawInput: string, start: number, hadScheme: boolean): ExtractedUrl | null => {
    const raw = trimUrlTail(rawInput);
    if (!raw) return null;
    const parsed = parseUrlToken(raw);
    if (!parsed) return null;
    const host = normalizeHost(parsed.hostname);
    if (!host) return null;
    const ipHost = isIpLiteral(parsed.hostname);
    if (!ipHost && !isValidHostname(host)) return null;
    const rawHost = rawHostOf(raw);
    const item: ExtractedUrl = {
      raw,
      start,
      end: start + raw.length,
      url: parsed,
      host,
      rawHost,
      isIpHost: ipHost,
      hadScheme,
    };
    urls.push(item);
    urlSpans.push({ start: item.start, end: item.end });
    if (!ipHost) rememberDomain(host, rawHost, start);
    addIndicator(start, { type: 'url', value: raw, normalized: raw });
    return item;
  };

  // URL regex A: explicit http(s) URLs. Stops at whitespace, quotes and angle brackets.
  const schemeUrlRe = /\bhttps?:\/\/[^\s<>"'`]+/gi;
  for (const match of text.matchAll(schemeUrlRe)) {
    if (match.index === undefined) continue;
    addUrl(match[0], match.index, true);
  }

  // URL regex B: www.-prefixed links in messages that omit the scheme.
  const wwwUrlRe = /\bwww\.[^\s<>"'`]+/gi;
  for (const match of text.matchAll(wwwUrlRe)) {
    if (match.index === undefined) continue;
    const span = { start: match.index, end: match.index + match[0].length };
    if (overlaps(span, urlSpans)) continue;
    addUrl(match[0], match.index, false);
  }

  // Domain regex: dotted ASCII hostname (or punycode TLD) with optional port and path.
  // Negative lookbehind rejects the domain part of an email address and mid-label matches.
  const bareHostRe =
    /(?<![@\w.-])((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59}))(?::\d{1,5})?(\/[^\s<>"'`]*)?/gi;
  for (const match of text.matchAll(bareHostRe)) {
    if (match.index === undefined) continue;
    const start = match.index;
    const full = match[0];
    const rawHost = match[1];
    const suffix = full.slice(rawHost.length); // optional :port and/or /path
    const span = { start, end: start + full.length };
    if (overlaps(span, urlSpans)) continue;
    const domain = normalizeHost(rawHost);
    const tld = domain.split('.').pop() ?? '';
    if (FILE_EXTENSIONS.has(tld)) continue;
    if (!isValidHostname(domain)) continue;

    if (suffix.length > 0) {
      // Bare host + path/port behaves like a link (e.g. "jazzcash-verify.xyz/login").
      addUrl(full, start, false);
    } else {
      standaloneDomains.push({ raw: rawHost, domain });
      rememberDomain(domain, rawHost, start);
      addIndicator(start, { type: 'domain', value: rawHost, normalized: domain });
      urlSpans.push(span);
    }
  }

  // IPv4 regex: four decimal octets, validated by isValidIpv4 below.
  const ipv4Re = /(?<![\d.])(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(?:\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}(?![\d.])/g;
  for (const match of text.matchAll(ipv4Re)) {
    if (match.index === undefined) continue;
    const start = match.index;
    const rawIp = match[0];
    if (!isValidIpv4(rawIp)) continue;
    const end = start + rawIp.length;
    const ipSpan = { start, end };
    if (overlaps(ipSpan, urlSpans)) continue;

    // Raw-IP link regex: optional :port and /path directly after the address.
    const tail = /^(?::\d{1,5})?(?:\/[^\s<>"'`]*)?/.exec(text.slice(end))?.[0] ?? '';
    const hasLinkTail = tail.startsWith('/') || /^:\d{1,5}(?:\/|$)/.test(tail);
    if (hasLinkTail) {
      const added = addUrl(rawIp + tail, start, false);
      if (added) continue;
    }
    if (!seenIps.has(rawIp)) {
      seenIps.add(rawIp);
      ips.push({ raw: rawIp, start, end });
      addIndicator(start, { type: 'ip', value: rawIp, normalized: rawIp });
    }
  }

  // IPv6 regex: compressed or full hex groups; validated by the URL parser below.
  const ipv6Re =
    /(?<![0-9a-f:])(?:[0-9a-f]{1,4}:){2,7}[0-9a-f]{0,4}(?![0-9a-f:])|(?<![0-9a-f:])::(?:[0-9a-f]{1,4}(?::[0-9a-f]{1,4}){0,6})?(?![0-9a-f:])/gi;
  for (const match of text.matchAll(ipv6Re)) {
    if (match.index === undefined) continue;
    const rawIp = match[0];
    if (!isValidIpv6(rawIp)) continue;
    const start = match.index;
    const span = { start, end: start + rawIp.length };
    if (overlaps(span, urlSpans)) continue;
    if (!seenIps.has(rawIp)) {
      seenIps.add(rawIp);
      ips.push({ raw: rawIp, start, end: span.end });
      addIndicator(start, { type: 'ip', value: rawIp, normalized: rawIp });
    }
  }

  // Pakistani mobile regex: 03XX-XXXXXXX, 03XXXXXXXXX, +92 3XX XXXXXXX, 923XXXXXXXXX.
  const phoneRe = /(?<!\d)(?:\+?92[\s-]?|0)3\d{2}[\s-]?\d{7}(?!\d)/g;
  for (const match of text.matchAll(phoneRe)) {
    if (match.index === undefined) continue;
    const raw = match[0];
    const start = match.index;
    const span = { start, end: start + raw.length };
    if (overlaps(span, urlSpans)) continue;
    const digits = raw.replace(/\D/g, '');
    const normalized = digits.startsWith('92') ? `0${digits.slice(2)}` : digits;
    if (!seenPhones.has(normalized)) {
      seenPhones.add(normalized);
      phones.push({ raw, start, end: span.end, normalized });
      addIndicator(start, { type: 'phone', value: raw, normalized });
    }
  }

  // CNIC regex: 13 digits, formatted 35202-1234567-1 or plain 3520212345671.
  const cnicRe = /(?<!\d)[1-7]\d{4}-?\d{7}-?\d(?!\d)/g;
  for (const match of text.matchAll(cnicRe)) {
    if (match.index === undefined) continue;
    const raw = match[0];
    const start = match.index;
    const span = { start, end: start + raw.length };
    if (overlaps(span, urlSpans)) continue;
    const digits = raw.replace(/\D/g, '');
    const normalized = `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}`;
    if (!seenCnics.has(normalized)) {
      seenCnics.add(normalized);
      cnics.push({ raw, start, end: span.end, normalized });
      addIndicator(start, { type: 'cnic', value: raw, normalized });
    }
  }

  // Single-token fallbacks for inputs the regexes could not see (e.g. ftp:// URL or IPv6).
  if (kind === 'URL' && urls.length === 0) {
    addUrl(text, 0, /^[a-z][a-z0-9+.-]*:\/\//i.test(text));
  }
  if (kind === 'DOMAIN') {
    const domain = normalizeHost(text);
    if (domains.length === 0 && isValidHostname(domain)) {
      standaloneDomains.push({ raw: text, domain });
      rememberDomain(domain, text, 0);
      addIndicator(0, { type: 'domain', value: text, normalized: domain });
    }
  }
  if (kind === 'IP' && ips.length === 0 && urls.length === 0) {
    const normalizedIp = stripIpBrackets(text);
    if (isIpLiteral(normalizedIp)) {
      ips.push({ raw: text, start: 0, end: text.length });
      addIndicator(0, { type: 'ip', value: text, normalized: normalizedIp });
    }
  }

  indicators.sort((a, b) => a.start - b.start);
  urls.sort((a, b) => a.start - b.start);
  domains.sort((a, b) => (domainPositions[a] ?? 0) - (domainPositions[b] ?? 0));

  return {
    urls,
    domains,
    domainRaw,
    standaloneDomains,
    ips,
    phones,
    cnics,
    indicators: indicators.map((entry) => entry.indicator),
  };
}
