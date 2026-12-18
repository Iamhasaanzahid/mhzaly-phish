import type { InputKind } from './types';

/** Hard cap from the product spec: 8 KB of UTF-8 text. */
export const MAX_INPUT_BYTES = 8192;

/** Product copy and the UI counter use 8000 characters. */
export const MAX_INPUT_CHARS = 8000;

export function countCharacters(text: string): number {
  return Array.from(text).length;
}

export function isOverCharLimit(text: string): boolean {
  return countCharacters(text) > MAX_INPUT_CHARS;
}

/**
 * Zero-width, bidi-control, soft-hyphen and BOM characters. Phishers use these
 * to break keyword matching or hide the real characters. They are stripped
 * before classification and never appear in evidence.
 */
const INVISIBLE_CHARS =
  /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u206F\uFEFF\u00AD\u180E]/g;

/**
 * Normalise untrusted input:
 * - NFKC compatibility normalisation (handles full-width lookalikes)
 * - strip zero-width / bidi control characters
 * - unify line endings, collapse runs of spaces/tabs but keep paragraphs
 * Case is preserved in what we display as evidence; every comparison is
 * case-insensitive and hostnames are lowercased separately.
 */
export function normalizeText(raw: string): string {
  return raw
    .normalize('NFKC')
    .replace(INVISIBLE_CHARS, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function utf8CharLength(codePoint: number): number {
  if (codePoint <= 0x7f) return 1;
  if (codePoint <= 0x7ff) return 2;
  if (codePoint <= 0xffff) return 3;
  return 4;
}

export function utf8ByteLength(text: string): number {
  let bytes = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp !== undefined) bytes += utf8CharLength(cp);
  }
  return bytes;
}

/** Cut text to at most maxBytes UTF-8 bytes without splitting a code point. */
export function truncateUtf8(text: string, maxBytes: number): string {
  let bytes = 0;
  let out = '';
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp === undefined) continue;
    const len = utf8CharLength(cp);
    if (bytes + len > maxBytes) break;
    out += ch;
    bytes += len;
  }
  return out;
}

export interface PreparedInput {
  text: string;
  inputBytes: number;
  truncated: boolean;
}

/**
 * Prepare raw user input. A massive paste is first limited to 64K characters
 * so normalisation cannot be abused, then normalised and capped at 8 KB.
 */
export function prepareInput(raw: string): PreparedInput {
  const bounded = raw.length > 65536 ? raw.slice(0, 65536) : raw;
  const normalized = normalizeText(bounded);
  const fullBytes = utf8ByteLength(normalized);
  if (fullBytes > MAX_INPUT_BYTES) {
    const text = truncateUtf8(normalized, MAX_INPUT_BYTES).trimEnd();
    return { text, inputBytes: utf8ByteLength(text), truncated: true };
  }
  return { text: normalized, inputBytes: fullBytes, truncated: false };
}

/**
 * Urdu-script matching normalisation used by PK-002 (and any other
 * deterministic matcher that compares Urdu text).
 *
 * - Removes diacritics / harakat (U+0610..U+061A, U+064B..U+065F, U+0670,
 *   U+06D6..U+06ED) and tatweel/kashida (U+0640). Phishers insert these to
 *   break naive keyword matching.
 * - Unifies the Arabic/Persian letter variants: ك -> ک, ي/ى -> ی,
 *   ھ/ة/ه -> ہ.
 * - Converts Arabic-Indic (U+0660..U+0669) and Eastern Arabic-Indic
 *   (U+06F0..U+06F9) digits to ASCII 0-9.
 *
 * Latin/English characters are untouched. `WithMap` also returns the source
 * UTF-16 index of every emitted character so evidence can quote the exact
 * original substring.
 */
const URDU_CHAR_MAP: Record<string, string> = {
  '\u0643': '\u06A9', // Arabic kaf -> Urdu kaf
  '\u064A': '\u06CC', // Arabic yeh -> Urdu yeh
  '\u0649': '\u06CC', // Alef maksura -> Urdu yeh
  '\u06BE': '\u06C1', // Do-chashmi heh -> heh
  '\u0629': '\u06C1', // Teh marbuta -> heh
  '\u0647': '\u06C1', // Arabic heh -> Urdu heh
};

function isUrduIgnorableCode(code: number): boolean {
  return (
    code === 0x0640 ||
    (code >= 0x0610 && code <= 0x061a) ||
    (code >= 0x064b && code <= 0x065f) ||
    code === 0x0670 ||
    (code >= 0x06d6 && code <= 0x06ed)
  );
}

function mapUrduCodeUnit(code: number, unit: string): string {
  if (code >= 0x0660 && code <= 0x0669) {
    return String.fromCharCode(0x30 + (code - 0x0660));
  }
  if (code >= 0x06f0 && code <= 0x06f9) {
    return String.fromCharCode(0x30 + (code - 0x06f0));
  }
  return URDU_CHAR_MAP[unit] ?? unit;
}

export interface NormalizedUrduText {
  text: string;
  /** map[i] is the UTF-16 index in the source of normalized character i. */
  map: number[];
}

export function normalizeUrduForMatchWithMap(input: string): NormalizedUrduText {
  let text = '';
  const map: number[] = [];
  for (let index = 0; index < input.length; index += 1) {
    const unit = input[index] ?? '';
    const code = input.charCodeAt(index);
    if (isUrduIgnorableCode(code)) continue;
    text += mapUrduCodeUnit(code, unit);
    map.push(index);
  }
  return { text, map };
}

export function normalizeUrduForMatch(input: string): string {
  return normalizeUrduForMatchWithMap(input).text;
}

/**
 * Documented Roman Urdu spelling variant map used before matching. Keys are
 * lowercased, punctuation-stripped tokens after collapsing 3+ repeated letters
 * to 2; values are the canonical token used by deterministic rules. The
 * original input is never modified — evidence always quotes the original word.
 */
export const ROMAN_URDU_VARIANT_MAP: Readonly<Record<string, string>> = {
  hai: 'hai',
  hy: 'hai',
  ha: 'hai',
  ae: 'hai',
  ai: 'hai',
  hoa: 'hua',
  hua: 'hua',
  hoya: 'hua',
  kr: 'kar',
  kro: 'kar',
  karo: 'kar',
  karoa: 'kar',
  karen: 'kar',
  karein: 'kar',
  krein: 'kar',
  kren: 'kar',
  pr: 'par',
  par: 'par',
  per: 'par',
  mubarak: 'mubarak',
  mubarik: 'mubarak',
  mbarak: 'mubarak',
  lottery: 'lottery',
  lotri: 'lottery',
  lotary: 'lottery',
  inam: 'inam',
  inaam: 'inam',
  anam: 'inam',
  nikal: 'nikla',
  nikli: 'nikla',
  nikla: 'nikla',
  mila: 'mila',
  mili: 'mila',
  mil: 'mila',
  jeeta: 'jeeta',
  jita: 'jeeta',
  jeeti: 'jeeta',
  claim: 'claim',
  clam: 'claim',
  claaim: 'claim',
  lakh: 'lakh',
  lac: 'lakh',
  lack: 'lakh',
  crore: 'crore',
  karor: 'crore',
  rs: 'rs',
  rupay: 'rs',
  rupees: 'rs',
  rupaye: 'rs',
  abhi: 'abhi',
  abi: 'abhi',
  abhee: 'abhi',
};

/** Collapse runs of 3+ repeated letters to 2 (e.g. "claaaim" -> "claaim"). */
export function collapseRepeatedLetters(value: string): string {
  return value.replace(/([a-z])\1{2,}/g, '$1$1');
}

/** Normalise one lowercased Roman token: strip handled by tokeniser, collapse + map. */
export function normalizeRomanToken(token: string): string {
  const lower = token.toLowerCase();
  const collapsed = collapseRepeatedLetters(lower);
  return ROMAN_URDU_VARIANT_MAP[collapsed] ?? collapsed;
}

export interface RomanMatchToken {
  /** Exact source token (original case, punctuation already split out). */
  raw: string;
  /** Lowercased, repeat-collapsed and variant-mapped token. */
  normalized: string;
  start: number;
  end: number;
}

/** Split text into ASCII-letter/digit tokens, stripping punctuation. */
export function tokenizeRomanText(input: string): RomanMatchToken[] {
  const tokens: RomanMatchToken[] = [];
  for (const match of input.matchAll(/[A-Za-z0-9]+/g)) {
    if (match.index === undefined) continue;
    const raw = match[0];
    tokens.push({
      raw,
      normalized: normalizeRomanToken(raw),
      start: match.index,
      end: match.index + raw.length,
    });
  }
  return tokens;
}

/**
 * Normalised Roman Urdu representation for deterministic matching:
 * lowercase, punctuation stripped (tokens split), 3+ repeated letters collapsed
 * to 2, then the documented variant map applied. Display still uses the
 * original input; evidence slices the exact matched original words.
 */
export function normalizeRomanForMatch(input: string): string {
  return tokenizeRomanText(input)
    .map((token) => token.normalized)
    .join(' ');
}

export function stripIpBrackets(host: string): string {
  const h = host.trim().toLowerCase();
  if (h.startsWith('[') && h.endsWith(']')) return h.slice(1, -1);
  return h;
}

export function isValidIpv4(value: string): boolean {
  const parts = value.split('.');
  if (parts.length !== 4) return false;
  return parts.every((part) => {
    if (!/^\d{1,3}$/.test(part)) return false;
    const n = Number(part);
    return n >= 0 && n <= 255;
  });
}

export function isValidIpv6(value: string): boolean {
  const candidate = stripIpBrackets(value);
  if (!candidate.includes(':')) return false;
  try {
    // WHATWG URL validates IPv6 syntax for us.
    const parsed = new URL(`http://[${candidate}]/`);
    return parsed.hostname.startsWith('[');
  } catch {
    return false;
  }
}

export function isIpLiteral(host: string): boolean {
  const h = stripIpBrackets(host);
  return isValidIpv4(h) || isValidIpv6(h);
}

export function normalizeHost(host: string): string {
  return stripIpBrackets(host)
    .toLowerCase()
    .replace(/\.+$/, '');
}

/** Multi-level public suffixes we need for registrable-domain and depth logic. */
export const MULTI_LEVEL_SUFFIXES: ReadonlySet<string> = new Set([
  'com.pk', 'gov.pk', 'edu.pk', 'org.pk', 'net.pk', 'gob.pk', 'fam.pk', 'web.pk', 'biz.pk',
  'co.uk', 'org.uk', 'ac.uk', 'gov.uk', 'com.au', 'net.au', 'org.au', 'co.in', 'com.br',
  'co.jp', 'com.sg', 'com.my', 'com.bd', 'co.id', 'com.tr', 'com.cn', 'com.mx', 'co.za',
  'com.ng', 'co.ke', 'com.eg', 'com.sa', 'com.ae', 'com.qa', 'com.kw', 'com.om', 'com.bh',
  'co.nz', 'com.hk', 'com.tw', 'com.ar', 'com.co', 'com.pe', 'com.ua', 'com.vn', 'co.th',
  'co.il', 'com.ph', 'com.ru', 'co.kr',
]);

export function hostLabels(host: string): string[] {
  const h = normalizeHost(host);
  if (!h) return [];
  return h.split('.').filter(Boolean);
}

/** Registrable domain (eTLD+1), e.g. a.b.example.com.pk -> example.com.pk. */
export function getRegistrableDomain(host: string): string {
  const labels = hostLabels(host);
  if (labels.length <= 2) return labels.join('.');
  const last2 = labels.slice(-2).join('.');
  if (MULTI_LEVEL_SUFFIXES.has(last2)) return labels.slice(-3).join('.');
  return last2;
}

/** Labels above the registrable domain: a.b.example.com -> ['a', 'b']. */
export function getSubdomainLabels(host: string): string[] {
  const labels = hostLabels(host);
  const regLabels = getRegistrableDomain(host).split('.').filter(Boolean);
  if (labels.length <= regLabels.length) return [];
  return labels.slice(0, labels.length - regLabels.length);
}

/** Public suffix of a host, e.g. example.com.pk -> com.pk, example.com -> com. */
export function getPublicSuffix(host: string): string {
  const labels = hostLabels(host);
  if (labels.length < 2) return labels.join('.');
  const last2 = labels.slice(-2).join('.');
  if (MULTI_LEVEL_SUFFIXES.has(last2)) return last2;
  return labels[labels.length - 1];
}

/** True when the host is in the .pk family, including subdomains of .pk. */
export function isPkFamily(host: string): boolean {
  const h = normalizeHost(host);
  return h === 'pk' || h.endsWith('.pk');
}

/** Structural DNS hostname check (not an IP). Accepts punycode TLDs. */
export function isValidHostname(host: string): boolean {
  const h = normalizeHost(host);
  if (!h || h.length > 253) return false;
  if (isIpLiteral(h)) return false;
  const labels = h.split('.');
  if (labels.length < 2) return false;
  if (!labels.every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) return false;
  const tld = labels[labels.length - 1];
  if (!/^(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/.test(tld)) return false;
  // A numeric final label is an IP fragment, never a hostname.
  if (/^\d+$/.test(tld)) return false;
  return true;
}

/** Parse a URL or URL-like token; bare hosts/paths get http:// for parsing. */
export function parseUrlToken(raw: string): URL | null {
  const token = raw.trim();
  if (!token) return null;
  let candidate = token;
  if (/^www\./i.test(candidate)) candidate = `http://${candidate}`;
  else if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(candidate)) candidate = `http://${candidate}`;
  try {
    return new URL(candidate);
  } catch {
    return null;
  }
}

const FILE_EXTENSIONS = new Set([
  'pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico', 'doc', 'docx', 'xls',
  'xlsx', 'ppt', 'pptx', 'txt', 'rtf', 'zip', 'rar', '7z', 'tar', 'gz', 'apk', 'aab', 'exe',
  'msi', 'dmg', 'iso', 'mp3', 'wav', 'mp4', 'mov', 'avi', 'mkv', 'csv', 'json', 'xml',
  'html', 'htm', 'css', 'js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'php', 'asp', 'aspx', 'jsp',
  'log', 'ini', 'yml', 'yaml', 'toml', 'md', 'sh', 'bat', 'py', 'java', 'class', 'jar', 'tmp',
  'bak', 'sql', 'db', 'sqlite', 'lock', 'woff', 'woff2', 'ttf', 'eot', 'map',
]);

/**
 * Heuristic: does this look like a pasted log line / log block rather than a
 * conversational message? Strong, anchored patterns only, so a normal SMS that
 * happens to contain the word "error" is not misclassified.
 */
export function looksLikeLog(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  // JSON object/array log record.
  if (/^[{[]/.test(trimmed)) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object') return true;
    } catch {
      // Not valid JSON; fall through to other log patterns.
    }
  }
  // ISO-8601 timestamp followed by time or log level, e.g. 2026-... ERROR ...
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2})?/.test(trimmed)) return true;
  // Syslog style: "Dec 18 01:22:33 host process[123]: ..."
  if (/^[A-Z][a-z]{2}\s+\d{1,2}\s+\d{2}:\d{2}:\d{2}\s+\S+/.test(trimmed)) return true;
  // Web server access log: "GET /path HTTP/1.1" 404 ...
  if (/\b(?:GET|POST|PUT|DELETE|PATCH|HEAD|OPTIONS)\s+\S+\s+HTTP\/\d(?:\.\d)?\b/.test(trimmed)) {
    return true;
  }
  // key=value logfmt with at least two pairs.
  const kvMatches = trimmed.match(/(?:^|\s)[a-z_][a-z0-9_.-]*=(?:"[^"]*"|\S+)/gi);
  if (kvMatches && kvMatches.length >= 2) return true;
  // Explicit log level inside brackets or after a timestamp-ish prefix.
  if (/^(?:\[[A-Z]+\]|(?:INFO|WARN|WARNING|ERROR|DEBUG|FATAL|CRITICAL)\b)/.test(trimmed)) {
    return true;
  }
  return false;
}

/**
 * Classify the cleaned input as URL, DOMAIN, IP, MESSAGE or LOG.
 * Empty input is reported as MESSAGE so the type stays exhaustive; the UI
 * blocks empty submissions before calling the analyzer.
 */
export function classifyInput(cleaned: string): InputKind {
  const text = cleaned.trim();
  if (!text) return 'MESSAGE';
  const isSingleToken = !/\s/.test(text);

  if (isSingleToken) {
    const unbracketed = stripIpBrackets(text);
    if (isValidIpv4(unbracketed) || isValidIpv6(unbracketed)) return 'IP';
    if (/^https?:\/\//i.test(text) || /^www\./i.test(text)) return 'URL';
    // Any other explicit scheme (ftp://, etc.) is still a URL.
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) return 'URL';
    // Bare host with path, query, fragment or port behaves like a URL.
    const bareHost = /^([a-z0-9.-]+\.[a-z]{2,63}|\[[0-9a-f:]+\])(?::\d{1,5})?(?:[/?#].*)?$/i.exec(
      text,
    );
    if (bareHost) {
      const hasUrlParts = /[/?#]/.test(text) || /:\d{1,5}(?:$|[/?#])/.test(text);
      const hostPart = bareHost[1];
      if (isIpLiteral(stripIpBrackets(hostPart))) {
        return hasUrlParts ? 'URL' : 'IP';
      }
      if (isValidHostname(hostPart) && FILE_EXTENSIONS.has(hostPart.split('.').pop()!.toLowerCase()) === false) {
        return hasUrlParts ? 'URL' : 'DOMAIN';
      }
    }
  }

  if (looksLikeLog(text)) return 'LOG';
  return 'MESSAGE';
}
