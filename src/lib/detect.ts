import { BRANDS, OFFICIAL_DOMAINS, SUSPICIOUS_TLDS } from './brands';
import type { ExtractedUrl } from './types';
import {
  normalizeRomanForMatch,
  normalizeUrduForMatch,
  normalizeUrduForMatchWithMap,
  tokenizeRomanText,
  getPublicSuffix,
  getRegistrableDomain,
  getSubdomainLabels,
  hostLabels,
  isPkFamily,
  normalizeHost,
} from './text';

/** Build a regex from a source string normalized with the same Urdu rules as the input. */
function urduRegex(source: string): RegExp {
  return new RegExp(normalizeUrduForMatch(source), 'giu');
}

/** Classic Levenshtein edit distance (insert, delete, substitute = 1 each). */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const current = new Array<number>(b.length + 1);
    current[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(
        (previous[j] ?? 0) + 1,
        (current[j - 1] ?? 0) + 1,
        (previous[j - 1] ?? 0) + cost,
      );
    }
    previous = current;
  }
  return previous[b.length] ?? 0;
}

/** Shannon entropy in bits per character. */
export function shannonEntropy(value: string): number {
  if (!value.length) return 0;
  const counts = new Map<string, number>();
  for (const ch of value) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  let entropy = 0;
  for (const count of counts.values()) {
    const p = count / value.length;
    entropy -= p * Math.log2(p);
  }
  return entropy;
}

export type BrandWhere = 'domain' | 'subdomain' | 'path';

export interface BrandHit {
  domain: string;
  brand: string;
  officialDomain: string;
  /** The token that resembled the brand, e.g. "jazzcash" or "jazzcsh". */
  token: string;
  where: BrandWhere;
  distance: number;
  /** How the token matched: exact token, edit distance, or brand as substring. */
  via: 'exact' | 'edit' | 'substring';
  /** Exact source text quoted in evidence: domain token or full URL when in path. */
  sourceRaw: string;
}

interface TokenCandidate {
  token: string;
  where: BrandWhere;
}

/** Domain labels and URL path segments are split on - _ . / and digits. */
function splitTokens(label: string): string[] {
  return label
    .toLowerCase()
    .split(/[-_./\d]+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function safeDecodePath(pathname: string): string {
  try {
    return decodeURIComponent(pathname);
  } catch {
    return pathname;
  }
}

/**
 * PK-001 lookalike detection for one domain.
 *
 * Rules:
 * 1. Official domains (and their subdomains) are never flagged.
 * 2. Any domain/subdomain label token is compared with every brand: exact
 *    match or Levenshtein distance <= 2 counts as a lookalike.
 * 3. A brand name (or <=2 edit lookalike) in a URL path token also counts.
 *
 * `sourceRaw` is the exact token as it appeared (host, or full URL if the hit
 * is in the path) and is used verbatim in evidence.
 */
export function detectBrandLookalike(
  domain: string,
  domainRaw: string,
  urls: ExtractedUrl[] = [],
): BrandHit | null {
  const host = normalizeHost(domain);
  if (!host) return null;
  const registrable = getRegistrableDomain(host);
  // Never flag an official domain of any brand in the array (subdomains included).
  if (OFFICIAL_DOMAINS.has(registrable)) return null;

  const candidates: TokenCandidate[] = [];
  for (const label of getSubdomainLabels(host)) {
    for (const token of splitTokens(label)) candidates.push({ token, where: 'subdomain' });
  }
  const suffixLabels = getPublicSuffix(host).split('.').length;
  const regLabels = hostLabels(registrable).slice(0, hostLabels(registrable).length - suffixLabels);
  for (const label of regLabels) {
    for (const token of splitTokens(label)) candidates.push({ token, where: 'domain' });
  }

  const ranked: (BrandHit & { rank: number })[] = [];
  const consider = (
    token: string,
    where: BrandWhere,
    sourceRaw: string,
    brandIndex: number,
  ): void => {
    if (token.length < 3) return;
    for (let b = 0; b < BRANDS.length; b += 1) {
      const brand = BRANDS[b];
      if (!brand) continue;
      // Token-only brands (no certain official domain) never flag a domain
      // by themselves; they are used only by PK-004 in message context.
      if (brand.officialDomains.length === 0) continue;
      const distance = levenshtein(token, brand.name);
      // Short brands (hbl, ubl, mcb, nbp, pta, fbr, zong, jazz, bisp — 4 letters
      // or fewer) require an EXACT token match only. "jazzy.com" and
      // "mcbride.com" are therefore never flagged.
      // Brands of 5+ letters also allow edit distance <= 2 and substring match.
      let via: 'exact' | 'edit' | 'substring' | null = null;
      if (distance === 0) via = 'exact';
      else if (brand.name.length >= 5) {
        if (token.includes(brand.name)) via = 'substring';
        else if (distance <= 2) via = 'edit';
      }
      if (!via) continue;
      const whereRank = where === 'domain' ? 0 : where === 'subdomain' ? 1 : 2;
      const viaRank = via === 'exact' ? 0 : via === 'substring' ? 1 : 2;
      ranked.push({
        domain: host,
        brand: brand.name,
        officialDomain: brand.officialDomains[0] ?? '',
        token,
        where,
        distance,
        via,
        sourceRaw,
        rank: whereRank * 100 + viaRank * 30 + distance * 5 + b,
      });
      void brandIndex;
    }
  };

  candidates.forEach((candidate, index) => {
    consider(candidate.token, candidate.where, domainRaw || host, index);
  });

  // Path tokens: "evil.com/jazzcash/login" or "evil.com/verify-jazzcash".
  const seenPaths = new Set<string>();
  for (const item of urls) {
    if (normalizeHost(item.host) !== host) continue;
    if (seenPaths.has(item.raw)) continue;
    seenPaths.add(item.raw);
    const decoded = safeDecodePath(item.url.pathname);
    for (const rawSegment of decoded.split('/')) {
      for (const token of splitTokens(rawSegment)) {
        // Only flag path tokens when the path itself is part of the pasted text.
        consider(token, 'path', item.raw, 0);
      }
    }
  }

  if (ranked.length === 0) return null;
  ranked.sort((a, b) => a.rank - b.rank || a.brand.localeCompare(b.brand));
  const best = ranked[0];
  if (!best) return null;
  const { rank: _rank, ...hit } = best;
  void _rank;
  return hit;
}

// ---------------------------------------------------------------------------
// PK-002: lure / urgency language
// ---------------------------------------------------------------------------

/**
 * Lure / urgency phrases in Roman Urdu, English and Urdu script. Kept as an
 * explicit documented list (not an LLM) so every match is explainable.
 * Entries are matched case-insensitively with token boundaries.
 */
export const LURE_TERMS: readonly string[] = [
  // Roman Urdu
  'account band',
  'account block',
  'account blocked',
  'account suspended',
  'sim block',
  'sim blocked',
  'sim band',
  'band hone wala',
  'band ho jayega',
  'band kar diya',
  'block hone wala',
  'suspend kar diya',
  'cnic verify',
  'tasdeeq',
  'turant',
  'foran',
  'fauran',
  'jaldi',
  'abhi',
  'inam',
  'inami',
  'lottery',
  'jeeto',
  'jeet gaye',
  'jeet liya',
  'mubarak ho',
  'bisp',
  'ehsaas',
  'last warning',
  'akhri warning',
  'aakhri warning',
  'warna account',
  'warna sim',
  // English
  'account suspended',
  'account blocked',
  'sim blocked',
  'verify now',
  'verify your account',
  'verify your cnic',
  'verify account',
  'click here',
  'click karen',
  'click karein',
  'suspended',
  'blocked',
  'urgent',
  'immediately',
  'last warning',
  'final notice',
  'final warning',
  'act now',
  'limited time',
  'expires today',
  'expiring today',
  'claim now',
  'claim your',
  'free gift',
  'you won',
  'you have won',
  'winner',
  'prize',
  'lottery',
  'refund',
  'tax refund',
  'fbr refund',
  'kyc',
  'kyc update',
  'reactivate',
  'deactivate',
  // Urdu script (matched after normalizeUrduForMatch: diacritics/tatweel
  // removed, ک/ك, ی/ي, ہ/ھ/ة and Arabic-Indic/Eastern digits unified).
  // Required documented terms:
  'اکاؤنٹ بند',
  'سم بند',
  'شناختی کارڈ',
  'سی این آئی سی',
  'انعام',
  'فوری',
  'تصدیق',
  'ویریفائی',
  'او ٹی پی',
  'پن کوڈ',
  'لنک پر کلک',
  'ابھی',
  'معطل',
  // Supporting Urdu lure/urgency vocabulary:
  'اکاؤنٹ بلاک',
  'سم بلاک',
  'بند ہو',
  'بلاک ہو',
  'شناختی کارڈ کی تصدیق',
  'تصدیق کریں',
  'فوری طور پر',
  'انعامی',
  'لاٹری',
  'جیت گئے',
  'جیت لیں',
  'مبارک ہو',
  'کلک کریں',
  'آخری وارننگ',
  'آخری انتباہ',
  'رقم واپس',
  'واپس حاصل کریں',
  'بے حد ضروری',
  'خبردار',
];

/**
 * Terms from LURE_TERMS that name the sensitive object being requested
 * (CNIC / OTP / PIN) rather than urgency. They live in the same documented
 * array, but on their own they do not count as "lure language" for PK-002;
 * detectSensitiveRequests decides whether a request is actually being made.
 */
export const SENSITIVE_OBJECT_TERMS: ReadonlySet<string> = new Set(
  ['شناختی کارڈ', 'سی این آئی سی', 'او ٹی پی', 'پن کوڈ'].map((term) => normalizeUrduForMatch(term)),
);

export interface TextMatch {
  /** Normalised term from the documented list. */
  term: string;
  /** Exact matched text from the input. */
  raw: string;
  start: number;
  end: number;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function termPattern(term: string): string {
  return escapeRegExp(term).replace(/\s+/g, '[\\s\\u00A0]+');
}

function isLatinTerm(term: string): boolean {
  return /^[\x20-\x7E]+$/.test(term);
}

/**
 * Roman/English token comparison: exact normalized match, or for terms of 6+
 * letters only (lure keywords) Levenshtein edit distance <= 1. Short words are
 * exact so ordinary text is not falsely matched.
 */
function tokenEditMatch(termToken: string, candidateToken: string): boolean {
  if (termToken === candidateToken) return true;
  if (termToken.length < 6) return false;
  if (Math.abs(termToken.length - candidateToken.length) > 1) return false;
  return levenshtein(termToken, candidateToken) <= 1;
}

interface LatinLurePattern {
  term: string;
  tokens: string[];
}

const LATIN_LURE_PATTERNS: LatinLurePattern[] = LURE_TERMS.filter(isLatinTerm).map((term) => ({
  term,
  tokens: normalizeRomanForMatch(term).split(' ').filter(Boolean),
}));

const URDU_LURE_PATTERNS: { term: string; regex: RegExp }[] = LURE_TERMS.filter(
  (term) => !isLatinTerm(term),
).map((rawTerm) => {
  const term = normalizeUrduForMatch(rawTerm);
  const body = termPattern(term);
  const boundary = `(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`;
  return { term, regex: new RegExp(boundary, 'giu') };
});

/**
 * Match Roman Urdu / English lure phrases with documented normalisation
 * (lowercase, punctuation stripped, 3+ repeats collapsed to 2, variant map)
 * and fuzzy edit distance <= 1 for keywords of 6+ letters. Evidence quotes
 * exact original words.
 */
function detectLatinLureLanguage(text: string): TextMatch[] {
  const tokens = tokenizeRomanText(text);
  const found: TextMatch[] = [];
  if (tokens.length === 0) return found;
  for (const { term, tokens: termTokens } of LATIN_LURE_PATTERNS) {
    if (termTokens.length === 0) continue;
    for (let start = 0; start + termTokens.length <= tokens.length; start += 1) {
      let matched = true;
      for (let offset = 0; offset < termTokens.length; offset += 1) {
        const candidate = tokens[start + offset];
        if (!candidate || !tokenEditMatch(termTokens[offset] ?? '', candidate.normalized)) {
          matched = false;
          break;
        }
      }
      if (!matched) continue;
      const first = tokens[start];
      const last = tokens[start + termTokens.length - 1];
      if (!first || !last) continue;
      found.push({
        term,
        raw: text.slice(first.start, last.end),
        start: first.start,
        end: last.end,
      });
    }
  }
  return found;
}

/**
 * Find lure/urgency phrases after Roman normalization, fuzzy matching and
 * Urdu-script matching normalization. `raw` and `start`/`end` always refer
 * back to the original text so evidence quotes exactly what the user pasted.
 */
export function detectLureLanguage(text: string): TextMatch[] {
  const found: TextMatch[] = [...detectLatinLureLanguage(text)];
  const { text: matchText, map } = normalizeUrduForMatchWithMap(text);
  for (const { term, regex } of URDU_LURE_PATTERNS) {
    regex.lastIndex = 0;
    for (const match of matchText.matchAll(regex)) {
      if (match.index === undefined) continue;
      const normStart = match.index;
      const normEnd = normStart + match[0].length;
      const rawStart = map[normStart] ?? text.length;
      const rawLast = normEnd > normStart ? map[normEnd - 1] ?? rawStart : rawStart;
      const rawEnd = Math.min(text.length, rawLast + 1);
      found.push({
        term,
        raw: text.slice(rawStart, rawEnd),
        start: rawStart,
        end: rawEnd,
      });
    }
  }
  // Prefer earliest, then longest match; drop overlaps so evidence stays readable.
  found.sort((a, b) => a.start - b.start || b.end - b.start - (a.end - a.start));
  const chosen: TextMatch[] = [];
  for (const match of found) {
    if (chosen.some((other) => match.start < other.end && match.end > other.start)) continue;
    chosen.push(match);
  }
  return chosen;
}

// ---------------------------------------------------------------------------
// PK-002: requests for OTP / PIN / CNIC / card number / CVV / password
// ---------------------------------------------------------------------------

export type SensitiveKind = 'otp' | 'pin' | 'cnic' | 'card' | 'cvv' | 'password';

export interface SensitiveRequest {
  kind: SensitiveKind;
  /** Exact input substring showing the request, e.g. "CNIC verify" or "share your OTP". */
  snippet: string;
  start: number;
  end: number;
  matched: string;
}

interface ObjectPattern {
  kind: SensitiveKind;
  regex: RegExp;
}

const SENSITIVE_OBJECTS: ObjectPattern[] = [
  {
    kind: 'otp',
    regex:
      urduRegex(String.raw`(?<![a-z0-9])(?:otp|o\.t\.p\.?|one[\s-]?time[\s-]?(?:password|code|pin))(?![a-z0-9])|(?<![\p{L}\p{N}])او\s*ٹی\s*پی(?![\p{L}\p{N}])`),
  },
  {
    kind: 'pin',
    regex:
      urduRegex(String.raw`(?<![a-z0-9])(?:pin(?:\s*(?:code|number))?|atm\s*pin)(?![a-z0-9])|(?<![\p{L}\p{N}])(?:پن\s*کوڈ|پن|اے\s*ٹی\s*ایم\s*پن)(?![\p{L}\p{N}])`),
  },
  {
    kind: 'cnic',
    regex:
      urduRegex(String.raw`(?<![a-z0-9])(?:cnic(?:\s*(?:number|no\.?))?|shanakhti\s+card|shahkhti\s+card|qomi\s+shanakhti\s+card|identity\s+card|id\s+card(?:\s+number)?)(?![a-z0-9])|(?<![\p{L}\p{N}])(?:شناختی\s*کارڈ(?:\s*نمبر)?|قومی\s*شناختی\s*کارڈ|شناختی|سی\s*این\s*آئی\s*سی(?:\s*نمبر)?)(?![\p{L}\p{N}])`),
  },
  {
    kind: 'card',
    regex:
      urduRegex(String.raw`(?<![a-z0-9])(?:card\s*(?:number|no\.?|ka\s+number)|(?:atm|debit|credit|bank)\s+card(?:\s*(?:number|no\.?))?|bank\s+card\s+number)(?![a-z0-9])|(?<![\p{L}\p{N}])(?:بینک\s*کارڈ\s*نمبر|کارڈ\s*نمبر|بینک\s*کارڈ|ای\s*ٹی\s*ایم\s*کارڈ|ڈیبٹ\s*کارڈ|کریڈٹ\s*کارڈ)(?![\p{L}\p{N}])`),
  },
  {
    kind: 'cvv',
    regex:
      urduRegex(String.raw`(?<![a-z0-9])(?:cvv|cvc|card\s+verification\s+value)(?![a-z0-9])|(?<![\p{L}\p{N}])(?:سی\s*وی\s*وی|کارڈ\s*کی\s*تصدیقی\s*قیمت)(?![\p{L}\p{N}])`),
  },
  {
    kind: 'password',
    regex:
      urduRegex(String.raw`(?<![a-z0-9])(?:password|passcode|pass\s*word)(?![a-z0-9])|(?<![\p{L}\p{N}])(?:پاس\s*ورڈ|پاس\s*کوڈ)(?![\p{L}\p{N}])`),
  },
];

// Combined verb pattern accepts either script (used inside a broader gap scan).
const REQUEST_VERBS_ANY =
  urduRegex(String.raw`(?<![a-z0-9])(?:share|send|bhej[a-z]*|bta[a-z]*|bata[a-z]*|bataye[a-z]*|provide|enter|daal[a-z]*|likh[a-z]*|type|forward|reply|confirm|verify|tasdeeq|update|de\s+do|de\s+dein|dein|den|dijiye|whatsapp|paste|submit)(?![a-z0-9])|(?<![\p{L}\p{N}])(?:بھیجیں|بھیج\s*دیں|بھیج\s*دو|شیئر\s*کریں|شیئر\s*کر\s*دیں|شیئر\s*کر\s*دو|شیئر|بتائیں|بتا\s*دیں|بتا\s*دو|فراہم\s*کریں|فراہم\s*کر\s*دیں|درج\s*کریں|لکھیں|لکھ\s*دیں|تصدیق\s*کریں|ویریفائی(?:\s*کریں)?|چیک\s*کریں|اپ\s*ڈیٹ\s*کریں|ڈال\s*دیں|ڈال\s*دیجیے|دیں|دیجیے|بھیج\s*دیجیے|شیئر\s*کر\s*دیں|کاپی\s*کریں)(?![\p{L}\p{N}])`);

const OBJECT_TO_VERB_FILLER = new Set([
  'code', 'codes', 'number', 'numbers', 'no', 'ko', 'ka', 'ki', 'ke', 'kay', 'sath', 'saath',
  'mujhe', 'humein', 'hamein', 'please', 'bhi', 'jaldi', 'turant', 'foran', 'fauran', 'abhi',
  'is', 'ye', 'yeh', 'apna', 'apni', 'aapka', 'aapki', 'details', 'detail', 'kripya', 'kindly',
  'or', 'aur', 'ya', 'verification', 'code', 'number', 'atm', 'debit', 'credit', 'bank', 'wallet',
  // Urdu filler words (normalized)
  'کی', 'کا', 'کے', 'کو', 'سے', 'میں', 'پر', 'اور', 'یا', 'بھی', 'اپنا', 'اپنی', 'اپنے',
  'براہ', 'کرم', 'برائے', 'مہربانی', 'فوری', 'ابھی', 'جلدی', 'مجھے', 'ہمیں', 'آپ', 'نمبر',
  'کوڈ', 'کارڈ', 'تصدیق', 'برائے', 'کرم',
]);

const VERB_TO_OBJECT_FILLER = new Set([
  'me', 'mujhe', 'humein', 'hamein', 'your', 'aapka', 'aapki', 'apna', 'apni', 'apne', 'the',
  'a', 'an', 'is', 'ye', 'yeh', 'that', 'this', 'please', 'kindly', 'ka', 'ki', 'ke', 'sath',
  'saath', 'and', 'or', 'ya', 'aur', 'jaldi', 'turant', 'foran', 'fauran', 'abhi', 'bhi', 'ko',
  // Urdu filler words (normalized)
  'کی', 'کا', 'کے', 'کو', 'سے', 'میں', 'پر', 'اور', 'یا', 'بھی', 'اپنا', 'اپنی', 'اپنے',
  'براہ', 'کرم', 'فوری', 'ابھی', 'مجھے', 'ہمیں', 'آپ', 'نمبر', 'کوڈ',
]);

/** Only short, harmless filler words may sit between request verb and object. */
function gapIsFiller(gap: string, allowed: Set<string>): boolean {
  const trimmed = gap.trim();
  if (!trimmed) return true;
  if (/[.!?\n]/.test(trimmed)) return false;
  const tokens = trimmed.toLowerCase().split(/[\s,:-]+/).filter(Boolean);
  if (tokens.length > 4) return false;
  return tokens.every((token) => allowed.has(token) || /^\d{4,8}$/.test(token));
}

const NEGATION_WORDS = /^(?:never|not|no|don'?t|dont|doesn'?t|cannot|can'?t|won'?t|mat|na|nahi|nahin|nai|kabhi|bilkul|ہرگز|نہ|مت|نہیں)$/i;
const NEGATION_TAIL = /\b(?:never|not|no|don'?t|dont|doesn'?t|cannot|can'?t|won'?t|mat|na|nahi|nahin|nai|kabhi|bilkul)\b(?:\s+[a-z']+){0,4}\s*$/i;

/**
 * Was the request verb negated? E.g. "never share your OTP", "do not share
 * OTP", "OTP share na karein", "OTP mat bhejein". We only look inside the
 * current clause (after the last punctuation mark) so an earlier "do not"
 * does not hide a later request.
 */
function isNegatedRequest(text: string, verbStart: number, verbEnd: number): boolean {
  const beforeRaw = text.slice(Math.max(0, verbStart - 48), verbStart);
  const clauseStart = Math.max(
    beforeRaw.lastIndexOf('.'), beforeRaw.lastIndexOf(','), beforeRaw.lastIndexOf(';'),
    beforeRaw.lastIndexOf('!'), beforeRaw.lastIndexOf('?'), beforeRaw.lastIndexOf('\n'),
    beforeRaw.lastIndexOf('۔'),
  );
  const before = beforeRaw.slice(clauseStart + 1).trim().toLowerCase();
  if (before) {
    // Urdu "نہ شیئر کریں": negated when نہ/مت directly precedes the verb.
    if (/(?:^|\s)(?:نہ|مت|نہیں)\s*$/.test(before)) return true;
    if (NEGATION_TAIL.test(before)) return true;
    const words = before.split(/\s+/).filter(Boolean);
    const last = words[words.length - 1];
    if (last && NEGATION_WORDS.test(last)) return true;
  }
  const after = text.slice(verbEnd, verbEnd + 24).toLowerCase();
  return /^\s*(?:na|mat|nahi|nahin|nai|نہ|مت|نہیں)(?![\p{L}\p{N}])/u.test(after);
}

/**
 * Find requests for OTP, PIN, CNIC, card number, CVV or password. A request needs a request
 * verb within a short filler-only window of a sensitive object, in either
 * order, and the verb must not be negated (so "never share your OTP" is clean).
 */
export function detectSensitiveRequests(text: string): SensitiveRequest[] {
  const { text: matchText, map } = normalizeUrduForMatchWithMap(text);
  const objects: { kind: SensitiveKind; start: number; end: number }[] = [];
  for (const { kind, regex } of SENSITIVE_OBJECTS) {
    regex.lastIndex = 0;
    for (const match of matchText.matchAll(regex)) {
      if (match.index === undefined) continue;
      objects.push({ kind, start: match.index, end: match.index + match[0].length });
    }
  }
  objects.sort((a, b) => a.start - b.start || a.end - b.end);

  interface MatchSpan {
    kind: SensitiveKind;
    start: number;
    end: number;
  }
  const spans: MatchSpan[] = [];

  // Object -> verb: "CNIC verify karein", "OTP bhejein", "شناختی کارڈ کی تصدیق کریں".
  for (const object of objects) {
    const windowEnd = Math.min(matchText.length, object.end + 40);
    const tail = matchText.slice(object.end, windowEnd);
    REQUEST_VERBS_ANY.lastIndex = 0;
    const verbMatch = REQUEST_VERBS_ANY.exec(tail);
    if (!verbMatch || verbMatch.index === undefined) continue;
    const gap = tail.slice(0, verbMatch.index);
    if (!gapIsFiller(gap, OBJECT_TO_VERB_FILLER)) continue;
    const verbStart = object.end + verbMatch.index;
    const verbEnd = verbStart + verbMatch[0].length;
    if (isNegatedRequest(matchText, verbStart, verbEnd)) continue;
    spans.push({ kind: object.kind, start: object.start, end: verbEnd });
  }

  // Verb -> object: "share your OTP", "send me the OTP", "اپنا OTP بھیجیں".
  REQUEST_VERBS_ANY.lastIndex = 0;
  for (const verb of matchText.matchAll(REQUEST_VERBS_ANY)) {
    if (verb.index === undefined) continue;
    const verbStart = verb.index;
    const verbEnd = verbStart + verb[0].length;
    if (isNegatedRequest(matchText, verbStart, verbEnd)) continue;
    for (const object of objects) {
      if (object.start < verbEnd) continue;
      const gap = matchText.slice(verbEnd, object.start);
      if (gap.length > 44) break;
      if (!gapIsFiller(gap, VERB_TO_OBJECT_FILLER)) continue;
      spans.push({ kind: object.kind, start: verbStart, end: object.end });
      break;
    }
  }

  // Deduplicate overlapping matches of the same kind, preferring the longer snippet.
  spans.sort((a, b) => a.start - b.start || a.end - b.end);
  const chosen: MatchSpan[] = [];
  for (const span of spans) {
    const duplicate = chosen.some(
      (other) => other.kind === span.kind && span.start < other.end && span.end > other.start,
    );
    if (!duplicate) chosen.push(span);
  }

  const mapSpan = (start: number, end: number): { start: number; end: number } => {
    if (end <= start) {
      const point = map[start] ?? text.length;
      return { start: point, end: point };
    }
    const rawStart = map[start] ?? text.length;
    const rawLast = map[end - 1] ?? rawStart;
    return { start: rawStart, end: rawLast + 1 };
  };

  return chosen.map((span) => {
    const mapped = mapSpan(span.start, span.end);
    const snippet = text.slice(mapped.start, mapped.end).trim();
    return {
      kind: span.kind,
      start: mapped.start,
      end: mapped.end,
      snippet,
      matched: snippet,
    };
  });
}

// ---------------------------------------------------------------------------
// PK-004: local Pakistani scam patterns (documented keyword lists)
// ---------------------------------------------------------------------------

/**
 * Every PK-004 keyword is documented here and matched case-insensitively with
 * token boundaries on message prose (links/domains/IPs are masked out first,
 * so a domain alone can never trigger a keyword). Hyphen/space variants are
 * treated as equivalent (`k-electric` = `k electric` = `kelectric`).
 *
 * Firing rule (enforced in analyze.ts): a matched category fires PK-004 ONLY
 * when the message also contains a link OR a request for CNIC/OTP/PIN/card/CVV/password
 * number OR a payment request.
 */
export const PARCEL_BRAND_TOKENS: readonly string[] = [
  'tcs', 'leopards', 'pakistan post', 'pakpost', 'dhl',
];
export const PARCEL_LURE_KEYWORDS: readonly string[] = [
  'parcel', 'courier', 'shipment', 'delivery failed', 'delivery attempt',
  'address update', 'customs fee', 'customs duty', 'redelivery',
  'parcel held', 'parcel pending', 'delivery pending', 'tracking number',
];
export const UTILITY_BRAND_TOKENS: readonly string[] = [
  'k-electric', 'k electric', 'kelectric', 'lesco', 'sngpl',
];
export const UTILITY_LURE_KEYWORDS: readonly string[] = [
  'bill overdue', 'connection cut', 'overdue bill', 'bill unpaid', 'bill due',
  'connection disconnected', 'disconnection notice', 'electricity bill',
  'gas bill', 'bijli bill', 'meter reading', 'outstanding bill',
];
/** Utility context words let a mentioned utility brand + bill/connection + trigger count. */
export const UTILITY_CONTEXT_KEYWORDS: readonly string[] = [
  'bill', 'connection', 'electricity', 'gas', 'meter', 'bijli', 'overdue',
  'disconnect', 'disconnected',
];
export const PRIZE_LOAN_JOB_KEYWORDS: readonly string[] = [
  'loan approved', 'ghar baithe kamayen', 'ghar baithe kamayein',
  'ghar baithe kamao', 'job offer', 'jeeto', 'inam', 'inam jeeta',
  'inam jeete', 'inam jeet gaya', 'inam jeet gaye', 'prize', 'cash prize',
  'lottery', 'personal loan', 'easy loan', 'loan mil gaya', 'loan approve',
  'job vacancy', 'part time job', 'online job', 'work from home',
  'daily income', 'earning opportunity', 'scholarship',
];
export const GROUP_INVITE_KEYWORDS: readonly string[] = [
  'join whatsapp group to earn', 'telegram task', 'join whatsapp group',
  'join telegram group', 'whatsapp task', 'telegram par task',
  'telegram se kamayen', 'whatsapp se kamayen', 'task se earning',
  'telegram earning', 'whatsapp earning', 'group join karke earn',
  'whatsapp group join karein', 'whatsapp group join karen',
  'whatsapp group join karain', 'tasks karke kamayen',
  'tasks karke kamayein', 'task complete karke paisay',
  'task complete karke paise', 'daily earning', 'ghar baithe kamayen',
];

/** All documented PK-004 lists in one object for audit/tests. */
export const PK004_KEYWORDS = {
  parcelBrands: PARCEL_BRAND_TOKENS,
  parcelLures: PARCEL_LURE_KEYWORDS,
  utilityBrands: UTILITY_BRAND_TOKENS,
  utilityLures: UTILITY_LURE_KEYWORDS,
  utilityContext: UTILITY_CONTEXT_KEYWORDS,
  prizeLoanJob: PRIZE_LOAN_JOB_KEYWORDS,
  groupInvite: GROUP_INVITE_KEYWORDS,
} as const;

export type LocalScamCategory = 'parcel' | 'utility' | 'prize-loan-job' | 'group-invite';

export interface LocalScamKeywordHit {
  keyword: string;
  raw: string;
  start: number;
  end: number;
}

export interface LocalScamMatch {
  category: LocalScamCategory;
  keywords: string[];
  brands: string[];
}

function keywordRegex(keyword: string): RegExp {
  const body = keyword
    .trim()
    .split(/[\s-]+/)
    .filter(Boolean)
    .map(escapeRegExp)
    .join('[\\s\\-_]*');
  return new RegExp(`(?<![a-z0-9])${body}(?![a-z0-9])`, 'giu');
}

const KEYWORD_REGEX_CACHE = new Map<string, RegExp>();

function keywordHits(text: string, keywords: readonly string[]): LocalScamKeywordHit[] {
  const found: LocalScamKeywordHit[] = [];
  for (const keyword of keywords) {
    let regex = KEYWORD_REGEX_CACHE.get(keyword);
    if (!regex) {
      regex = keywordRegex(keyword);
      KEYWORD_REGEX_CACHE.set(keyword, regex);
    }
    regex.lastIndex = 0;
    for (const match of text.matchAll(regex)) {
      if (match.index === undefined) continue;
      found.push({
        keyword,
        raw: match[0],
        start: match.index,
        end: match.index + match[0].length,
      });
    }
  }
  found.sort((a, b) => a.start - b.start || b.end - b.start - (a.end - a.start));
  const chosen: LocalScamKeywordHit[] = [];
  for (const hit of found) {
    if (chosen.some((other) => hit.start < other.end && hit.end > other.start)) continue;
    chosen.push(hit);
  }
  return chosen;
}

/**
 * Detect PK-004 local scam categories in message prose. Every hit exposes the
 * documented keyword(s) and brand token(s) that matched; callers decide the
 * trigger (link or sensitive/payment request).
 */
export function detectLocalScamPatterns(prose: string): LocalScamMatch[] {
  if (!prose.trim()) return [];
  const matches: LocalScamMatch[] = [];

  // (a) parcel/courier lure mentioning a carrier brand.
  const parcelLures = keywordHits(prose, PARCEL_LURE_KEYWORDS);
  const parcelBrands = keywordHits(prose, PARCEL_BRAND_TOKENS);
  if (parcelLures.length > 0 && parcelBrands.length > 0) {
    matches.push({
      category: 'parcel',
      keywords: parcelLures.map((hit) => hit.raw),
      brands: parcelBrands.map((hit) => hit.raw),
    });
  }

  // (b) utility bill / disconnection lure (brand + bill context, or bill overdue / connection cut).
  const utilityLures = keywordHits(prose, UTILITY_LURE_KEYWORDS);
  const utilityBrands = keywordHits(prose, UTILITY_BRAND_TOKENS);
  const utilityContext = keywordHits(prose, UTILITY_CONTEXT_KEYWORDS);
  if (utilityLures.length > 0 || (utilityBrands.length > 0 && utilityContext.length > 0)) {
    matches.push({
      category: 'utility',
      keywords: (utilityLures.length > 0 ? utilityLures : utilityContext).map((hit) => hit.raw),
      brands: utilityBrands.map((hit) => hit.raw),
    });
  }

  // (c) prize / loan / easy-money job lures.
  const prizeHits = keywordHits(prose, PRIZE_LOAN_JOB_KEYWORDS);
  if (prizeHits.length > 0) {
    matches.push({
      category: 'prize-loan-job',
      keywords: prizeHits.map((hit) => hit.raw),
      brands: [],
    });
  }

  // (d) fake WhatsApp/Telegram group or task invites.
  const groupHits = keywordHits(prose, GROUP_INVITE_KEYWORDS);
  if (groupHits.length > 0) {
    matches.push({
      category: 'group-invite',
      keywords: groupHits.map((hit) => hit.raw),
      brands: [],
    });
  }

  return matches;
}

// ---------------------------------------------------------------------------
// PK-005: prize / money claim without a link (claim + amount + call-to-action)
// ---------------------------------------------------------------------------

/**
 * Documented PK-005 vocabulary. All terms are matched after Roman Urdu
 * normalisation (lowercase, punctuation stripped, 3+ repeats collapsed to 2,
 * variant map) and, for tokens of 6+ letters, fuzzy edit distance <= 1.
 */
export const PK005_CLAIM_TERMS: readonly string[] = [
  'mubarak', 'lottery', 'inam', 'jeeta', 'nikla', 'mila', 'won', 'winner', 'prize',
];
export const PK005_AMOUNT_WORDS: readonly string[] = [
  'lakh', 'crore', 'hazar', 'rs', 'rupees',
];
export const PK005_ACTION_TERMS: readonly string[] = [
  'claim', 'click', 'link', 'lnk', 'abhi', 'turant', 'verify', 'apply', 'bhejein', 'send',
];

export interface PrizeClaimMatch {
  claims: TextMatch[];
  /** Exact original amount token(s), e.g. "1", "lakh", "25000", "rs", "$". */
  amounts: string[];
  actions: TextMatch[];
}

function matchClaimToken(token: { raw: string; normalized: string; start: number; end: number }): TextMatch | null {
  // "mile" is a common Roman Urdu spelling of "mila" (e.g. "25000 rs mile hain").
  const candidate = token.normalized === 'mile' ? 'mila' : token.normalized;
  for (const term of PK005_CLAIM_TERMS) {
    if (tokenEditMatch(term, candidate)) {
      return { term, raw: token.raw, start: token.start, end: token.end };
    }
  }
  return null;
}

function matchActionToken(token: { raw: string; normalized: string; start: number; end: number }): TextMatch | null {
  for (const term of PK005_ACTION_TERMS) {
    if (tokenEditMatch(term, token.normalized)) {
      return { term, raw: token.raw, start: token.start, end: token.end };
    }
  }
  return null;
}

/**
 * Detect a prize/money claim (win word + amount + call-to-action) for PK-005.
 * Deterministic and explainable: returns the exact original matched words.
 */
export function detectPrizeClaimPattern(text: string): PrizeClaimMatch | null {
  const tokens = tokenizeRomanText(text);
  if (tokens.length === 0) return null;
  const claimHits: TextMatch[] = [];
  const actionHits: TextMatch[] = [];
  const amountHits: { raw: string; start: number }[] = [];
  const amountWordSet = new Set(PK005_AMOUNT_WORDS);

  for (const token of tokens) {
    const claim = matchClaimToken(token);
    if (claim) claimHits.push(claim);
    const action = matchActionToken(token);
    if (action) actionHits.push(action);
    if (/^\d{4,}$/.test(token.normalized) || amountWordSet.has(token.normalized)) {
      amountHits.push({ raw: token.raw, start: token.start });
    }
  }

  // Comma-grouped amounts such as 25,000 or 1,00,000 (tokenizer splits on commas).
  for (const match of text.matchAll(/(?<![\d,])\d{1,3}(?:,\d{2,3})+(?![\d,])/g)) {
    if (match.index === undefined) continue;
    if (match[0].replace(/\D/g, '').length >= 4) {
      amountHits.push({ raw: match[0], start: match.index });
    }
  }
  // Dollar sign is an explicit amount marker.
  const dollarIndex = text.indexOf('$');
  if (dollarIndex >= 0) amountHits.push({ raw: '$', start: dollarIndex });

  amountHits.sort((a, b) => a.start - b.start);
  const amounts = Array.from(new Set(amountHits.map((hit) => hit.raw)));
  if (claimHits.length === 0 || amounts.length === 0 || actionHits.length === 0) return null;

  return { claims: claimHits, amounts, actions: actionHits };
}

/** Exact original word `link` / `lnk` (used as a link request for PK-002). */
export function detectLinkWord(text: string): TextMatch | null {
  for (const token of tokenizeRomanText(text)) {
    if (token.normalized === 'link' || token.normalized === 'lnk') {
      return { term: token.normalized, raw: token.raw, start: token.start, end: token.end };
    }
  }
  return null;
}

/**
 * Documented payment-request patterns: request verbs + payment objects, wallet
 * account/number requests, or an amount with a transfer verb. These are used
 * only as a PK-004 trigger (the message asks the reader to pay/transfer), and
 * never score by themselves.
 */
export const PAYMENT_REQUEST_PATTERNS: readonly RegExp[] = [
  /(?<![a-z0-9])(?:send|pay|transfer|deposit|submit|provide|share)\s+(?:the\s+|your\s+|an?\s+|some\s+)?(?:payment|fees?|charges|advance|deposit|amount|money|dues|tax|customs\s+(?:fee|duty)|processing\s+fee|delivery\s+fee|bill|install?ment)(?![a-z0-9])/giu,
  /(?<![a-z0-9])(?:payment|fees?|charges|advance|deposit|amount|money|dues|tax|customs\s+(?:fee|duty)|processing\s+fee|delivery\s+fee|bill|install?ment|qist|easypaisa|jazzcash)(?:\s+[a-z0-9]+){0,4}\s+(?:bhej[a-z]*|bhejo|jama\s+kar[a-z]*|transfer\s+kar[a-z]*|pay\s+kar[a-z]*|ada\s+kar[a-z]*|karein|kar\s+dein|dein|do)(?![a-z0-9])/giu,
  /(?<![a-z0-9])(?:bhej[a-z]*|bhejo|jama\s+kar[a-z]*|transfer\s+kar[a-z]*|pay\s+kar[a-z]*|ada\s+kar[a-z]*|dein|do)\s+(?:yeh\s+|ye\s+|the\s+|apna\s+|aap\s+ka\s+)?(?:payment|fees?|charges|advance|deposit|amount|money|dues|tax|customs\s+(?:fee|duty)|processing\s+fee|delivery\s+fee|bill|easypaisa|jazzcash)(?![a-z0-9])/giu,
  /(?<![a-z0-9])(?:easypaisa|jazzcash|easy\s+paisa|jazz\s+cash)\s+(?:account\s+)?(?:number|no\.?|account)(?![a-z0-9])/giu,
  /(?<![a-z0-9])(?:easypaisa|jazzcash|easy\s+paisa|jazz\s+cash)(?:[^.!?\n]{0,24})(?:par|pe|mein|me)\s+(?:bhej[a-z]*|transfer|send|pay|deposit)/giu,
  /(?<![a-z0-9])(?:rs\.?|pkr|rupees?)\s*\d[\d,]*[^.!?\n]{0,24}(?:bhej[a-z]*|jama|transfer|pay|ada\s+kar[a-z]*|deposit|send)(?![a-z0-9])/giu,
  /(?<![a-z0-9])\d[\d,]*\s*(?:rs\.?|pkr|rupees?)[^.!?\n]{0,24}(?:bhej[a-z]*|jama|transfer|pay|ada\s+kar[a-z]*|deposit|send)(?![a-z0-9])/giu,
];

/** Find payment-request snippets (exact input text) for the PK-004 trigger/evidence. */
export function detectPaymentRequests(text: string): string[] {
  const found: string[] = [];
  for (const regex of PAYMENT_REQUEST_PATTERNS) {
    regex.lastIndex = 0;
    for (const match of text.matchAll(regex)) {
      const raw = match[0].trim();
      if (raw) found.push(raw);
    }
  }
  return Array.from(new Set(found));
}

// ---------------------------------------------------------------------------
// Domain rules: DOM-001..DOM-004 (DOM-005 is created from live RDAP in analyze)
// ---------------------------------------------------------------------------

export interface DomainSignal {
  ruleId: 'DOM-001' | 'DOM-002' | 'DOM-003' | 'DOM-004';
  /** Points defined by the spec. */
  points: number;
  /** Exact evidence text. */
  evidence: string;
  /** Values used for localised reasons. */
  host: string;
  label?: string;
  entropy?: number;
  length?: number;
  depth?: number;
  subdomain?: string;
  tld?: string;
}

/**
 * DOM-001 punycode (+15), DOM-002 high entropy (+15), DOM-003 deep subdomain
 * (+10), DOM-004 suspicious TLD (+10). .pk family is never flagged by DOM-004.
 */
export function detectDomainSignals(domain: string): DomainSignal[] {
  const host = normalizeHost(domain);
  if (!host) return [];
  const signals: DomainSignal[] = [];
  const labels = hostLabels(host);

  // DOM-001: any xn-- label.
  const punyLabel = labels.find((label) => label.startsWith('xn--'));
  if (punyLabel) {
    signals.push({
      ruleId: 'DOM-001',
      points: 15,
      evidence: `Host "${host}" contains punycode label "${punyLabel}" (xn-- prefix).`,
      host,
      label: punyLabel,
    });
  }

  // DOM-002: Shannon entropy >= 3.8 and length >= 12 on a single unbroken
  // token. Hyphen/underscore-separated words ("jazzcash-verify-now") are
  // normal phishing wording, not random labels, so only their tokens are
  // measured. One finding per host (highest entropy).
  let entropyCandidate: { label: string; entropy: number } | null = null;
  for (const label of labels) {
    for (const token of label.split(/[-_]+/).filter(Boolean)) {
      if (token.length < 12) continue;
      const entropy = shannonEntropy(token);
      if (entropy >= 3.8 && (!entropyCandidate || entropy > entropyCandidate.entropy)) {
        entropyCandidate = { label: token, entropy };
      }
    }
  }
  if (entropyCandidate) {
    const rounded = Math.round(entropyCandidate.entropy * 100) / 100;
    signals.push({
      ruleId: 'DOM-002',
      points: 15,
      evidence: `Host "${host}" has high-entropy label "${entropyCandidate.label}" (Shannon entropy ${rounded.toFixed(2)}, length ${entropyCandidate.label.length}).`,
      host,
      label: entropyCandidate.label,
      entropy: rounded,
      length: entropyCandidate.label.length,
    });
  }

  // DOM-003: subdomain depth >= 4.
  const subs = getSubdomainLabels(host);
  if (subs.length >= 4) {
    signals.push({
      ruleId: 'DOM-003',
      points: 10,
      evidence: `Host "${host}" has subdomain depth ${subs.length} (threshold 4): "${subs.join('.')}".`,
      host,
      depth: subs.length,
      subdomain: subs.join('.'),
    });
  }

  // DOM-004: suspicious TLD. The whole .pk family is exempt.
  const tld = labels[labels.length - 1] ?? '';
  if (tld && !isPkFamily(host) && SUSPICIOUS_TLDS.has(tld)) {
    signals.push({
      ruleId: 'DOM-004',
      points: 10,
      evidence: `Host "${host}" uses suspicious TLD ".${tld}" from the documented list.`,
      host,
      tld,
    });
  }

  return signals;
}

/** Export for tests and README docs: is this TLD treated as suspicious here? */
export function isSuspiciousTld(domain: string): boolean {
  const host = normalizeHost(domain);
  const tld = hostLabels(host).pop() ?? '';
  return Boolean(tld) && !isPkFamily(host) && SUSPICIOUS_TLDS.has(tld);
}
