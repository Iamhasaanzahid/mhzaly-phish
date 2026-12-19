import { OFFICIAL_DOMAINS, SHORTENER_DOMAINS } from './brands';
import { ADVICE, CATEGORY_LABELS, HEADLINES, SAFE_NO_LINK_HINT } from './copy';
import {
  detectBrandLookalike,
  detectDomainSignals,
  detectLinkWord,
  detectLocalScamPatterns,
  detectLureLanguage,
  detectPaymentRequests,
  detectPrizeClaimPattern,
  detectSensitiveRequests,
  SENSITIVE_OBJECT_TERMS,
  type LocalScamCategory,
  type LocalScamMatch,
  type PrizeClaimMatch,
  type SensitiveRequest,
  type TextMatch,
} from './detect';
import {
  hasARecord,
  hasDmarcRecord,
  hasSpfRecord,
  isDefinitive,
  lookupDomainDns,
  MAX_DNS_DOMAINS,
  skippedRecord,
} from './dns';
import { extractIndicators } from './extract';
import { lookupRdap } from './rdap';
import {
  classifyInput,
  getRegistrableDomain,
  prepareInput,
  stripIpBrackets,
} from './text';
import type {
  AnalysisResult,
  DnsDomainResult,
  DnsRecordResult,
  DohProvider,
  Finding,
  FindingCategory,
  LocalizedText,
  Origin,
  RdapResult,
  Reason,
  RuleId,
  Verdict,
} from './types';

export interface AnalyzeOptions {
  /** DNS fetch implementation (tests inject a mock; the app uses browser fetch). */
  fetcher?: typeof fetch;
  /** RDAP fetch implementation. */
  rdapFetcher?: typeof fetch;
  /** Full DNS lookup override for unit tests. */
  lookupDomain?: (domain: string) => Promise<DnsDomainResult>;
  /** Full RDAP lookup override for unit tests. */
  lookupRdap?: (domain: string) => Promise<RdapResult>;
  /** True for scripted "Show me a trap" runs: every finding is tagged SIMULATED. */
  simulated?: boolean;
  now?: number;
  id?: string;
  createdAt?: string;
}

interface DraftFinding {
  ruleId: RuleId;
  title: string;
  points: number;
  evidence: string;
  origin: Origin;
  category: FindingCategory;
  reasons: LocalizedText;
}

const SCORING_ORDER: RuleId[] = [
  'PK-001', 'PK-002', 'PK-003', 'PK-004', 'PK-005',
  'DOM-001', 'DOM-002', 'DOM-003', 'DOM-004', 'DOM-005',
  'URL-001', 'DNS-001', 'DNS-002', 'COR-001',
];
const OBSERVATION_ORDER: RuleId[] = ['DNS-000', 'DNS-ERR', 'SAFE-001', 'SAFE-002'];

/** Tier thresholds from the spec. */
export function scoreToVerdict(score: number): Verdict {
  if (score <= 24) return 'SAFE';
  if (score <= 49) return 'SUSPICIOUS';
  return 'DANGEROUS';
}

export function clampScore(score: number): number {
  if (!Number.isFinite(score)) return 0;
  return Math.max(0, Math.min(100, Math.round(score)));
}

function quoteList(values: string[], limit = 6): string {
  const unique = Array.from(new Set(values));
  const shown = unique.slice(0, limit).map((value) => `"${value}"`);
  if (unique.length > limit) shown.push(`(+${unique.length - limit} more)`);
  return shown.join(', ');
}

function rawTokenFor(sourceRaw: string, normalizedToken: string): string {
  const parts = sourceRaw.split(/[._\-/?#=&\s]+/);
  return parts.find((part) => part.toLowerCase() === normalizedToken) ?? normalizedToken;
}

function providerLabel(provider?: DohProvider): string {
  if (provider === 'cloudflare') return 'Cloudflare DoH';
  if (provider === 'google') return 'Google DoH';
  return 'live DoH';
}

function providersUsed(records: DnsRecordResult[]): string {
  const names = new Set<string>();
  for (const record of records) {
    if (record.provider) names.add(providerLabel(record.provider));
  }
  return names.size ? Array.from(names).join(' / ') : 'live DoH';
}

function pk001Draft(
  hit: NonNullable<ReturnType<typeof detectBrandLookalike>>,
  sourceRaw: string,
): DraftFinding {
  const rawToken = rawTokenFor(sourceRaw, hit.token);
  const how =
    hit.via === 'substring'
      ? `contains the brand "${hit.brand}" as a substring`
      : `resembles brand "${hit.brand}" (edit distance ${hit.distance})`;
  let evidence: string;
  if (hit.where === 'path') {
    evidence = `URL "${sourceRaw}" uses "${rawToken}" as a path token that ${how}; official domain: ${hit.officialDomain}.`;
  } else if (hit.where === 'subdomain') {
    evidence = `Host "${sourceRaw}" uses "${rawToken}" as a subdomain token that ${how}; official domain: ${hit.officialDomain}.`;
  } else {
    evidence = `Host "${sourceRaw}" contains token "${rawToken}" that ${how}; official domain: ${hit.officialDomain}.`;
  }
  return {
    ruleId: 'PK-001',
    title: 'Lookalike of a local brand',
    points: 30,
    evidence,
    origin: 'RULE MATCH',
    category: 'brand',
    reasons: {
      roman: `Yeh domain ${hit.brand} jaisa lagta hai lekin official nahi hai (${hit.domain})`,
      en: `This domain looks like the brand ${hit.brand} but is not official (${hit.domain}).`,
      ur: `یہ ڈومین ${hit.brand} جیسا لگتا ہے لیکن آفیشل نہیں ہے (${hit.domain})۔`,
    },
  };
}

function pk002Draft(
  lures: ReturnType<typeof detectLureLanguage>,
  requests: SensitiveRequest[],
  hasLink: boolean,
  primaryLink: string | null,
  linkWord: TextMatch | null,
): DraftFinding | null {
  const hasOtpPin = requests.some((request) =>
    ['otp', 'pin', 'cvv', 'password'].includes(request.kind),
  );
  // Sensitive object names (CNIC / OTP / PIN) live in the documented Urdu term
  // array, but only real urgency phrases count as lure language here.
  const realLures = lures.filter((lure) => !SENSITIVE_OBJECT_TERMS.has(lure.term));

  if (realLures.length > 0 && (hasLink || requests.length > 0)) {
    const lureRaws = realLures.map((lure) => lure.raw);
    const reqSnippets = requests.map((request) => request.snippet);
    const parts: string[] = [`Lure/urgency: ${quoteList(lureRaws)}`];
    if (hasLink && primaryLink) parts.push(`link: "${primaryLink}"`);
    else if (hasLink && linkWord) parts.push(`link request: ${quoteList([linkWord.raw])}`);
    if (reqSnippets.length) parts.push(`sensitive request: ${quoteList(reqSnippets)}`);
    const evidence = `${parts.join('; ')}.`;
    return {
      ruleId: 'PK-002',
      title: 'Lure or urgency language with a link or sensitive-data request',
      points: 30,
      evidence,
      origin: 'RULE MATCH',
      category: 'lure',
      reasons: {
        roman: 'Message mein jaldi karwane wali ya CNIC/OTP maangne wali zubaan hai',
        en: 'The message uses urgent language or asks for CNIC/OTP.',
        ur: 'پیغام میں جلدی کرانے والی یا شناختی کارڈ/OTP مانگنے والی زبان ہے۔',
      },
    };
  }

  if (requests.length > 0 && hasOtpPin && realLures.length === 0) {
    const snippets = requests.map((request) => request.snippet);
    return {
      ruleId: 'PK-002',
      title: 'Request for OTP or PIN without lure language',
      points: 25,
      evidence: `Sensitive request without lure language: ${quoteList(snippets)}.`,
      origin: 'RULE MATCH',
      category: 'lure',
      reasons: {
        roman: 'Message mein jaldi karwane wali ya CNIC/OTP maangne wali zubaan hai',
        en: 'The message uses urgent language or asks for CNIC/OTP.',
        ur: 'پیغام میں جلدی کرانے والی یا شناختی کارڈ/OTP مانگنے والی زبان ہے۔',
      },
    };
  }

  return null;
}

const LOCAL_SCAM_LABELS: Record<LocalScamCategory, string> = {
  parcel: 'parcel/courier',
  utility: 'utility bill',
  'prize-loan-job': 'prize/loan/job',
  'group-invite': 'fake group invite',
};

const LOCAL_SCAM_REASONS: Record<LocalScamCategory, LocalizedText> = {
  parcel: {
    roman: 'Parcel/courier ke naam par delivery, address ya customs fee wala local scam pattern hai jo link ya payment/maloomat maang raha hai.',
    en: 'A local parcel/courier scam pattern (delivery, address or customs fee) is asking for a link, payment or details.',
    ur: 'پارسل/کورئیر کے نام پر ڈیلیوری، ایڈریس یا کسٹمز فیس والا مقامی سکیم پیٹرن ہے جو لنک یا ادائیگی/معلومات مانگ رہا ہے۔',
  },
  utility: {
    roman: 'Bijli/gas bill ya connection cut wala local scam pattern hai jo link ya payment/maloomat maang raha hai.',
    en: 'A local utility bill/disconnection scam pattern is asking for a link, payment or details.',
    ur: 'بجلی/گیس بل یا کنکشن کٹ والا مقامی سکیم پیٹرن ہے جو لنک یا ادائیگی/معلومات مانگ رہا ہے۔',
  },
  'prize-loan-job': {
    roman: 'Inam, loan ya job offer wala local scam pattern hai jo link ya payment/maloomat maang raha hai.',
    en: 'A local prize, loan or job-offer scam pattern is asking for a link, payment or details.',
    ur: 'انعام، قرض یا نوکری کی پیشکش والا مقامی سکیم پیٹرن ہے جو لنک یا ادائیگی/معلومات مانگ رہا ہے۔',
  },
  'group-invite': {
    roman: 'WhatsApp group ya Telegram task wala fake earning invite hai jo link ya payment/maloomat maang raha hai.',
    en: 'A fake WhatsApp group/Telegram task earning invite is asking for a link, payment or details.',
    ur: 'واٹس ایپ گروپ یا ٹیلی گرام ٹاسک والا جعلی کمائی دعوت نامہ ہے جو لنک یا ادائیگی/معلومات مانگ رہا ہے۔',
  },
};

/** Mask links, standalone domains and raw IPs so keyword matchers only inspect message prose. */
function messageProse(text: string, extraction: ReturnType<typeof extractIndicators>): string {
  const spans: { start: number; end: number }[] = [
    ...extraction.urls.map((item) => ({ start: item.start, end: item.end })),
    ...extraction.ips.map((item) => ({ start: item.start, end: item.end })),
  ];
  const lowerText = text.toLowerCase();
  for (const item of extraction.standaloneDomains) {
    const needle = item.raw.toLowerCase();
    if (!needle) continue;
    let from = 0;
    for (;;) {
      const idx = lowerText.indexOf(needle, from);
      if (idx < 0) break;
      spans.push({ start: idx, end: idx + needle.length });
      from = idx + needle.length;
    }
  }
  if (spans.length === 0) return text;
  const chars = text.split('');
  for (const span of spans) {
    const start = Math.max(0, span.start);
    const end = Math.min(text.length, span.end);
    for (let i = start; i < end; i += 1) {
      if (chars[i] !== '\n' && chars[i] !== '\r') chars[i] = ' ';
    }
  }
  return chars.join('');
}

function pk004Draft(
  matches: LocalScamMatch[],
  primaryLink: string | null,
  sensitiveSnippets: string[],
  paymentSnippets: string[],
): DraftFinding {
  const categories = Array.from(new Set(matches.map((match) => match.category)));
  const labels = categories.map((category) => LOCAL_SCAM_LABELS[category]);
  const keywords = matches.flatMap((match) => match.keywords);
  const brands = matches.flatMap((match) => match.brands);
  const parts: string[] = [
    `Local scam pattern (${labels.join(', ')}): keywords ${quoteList(keywords)}`,
  ];
  if (brands.length > 0) parts.push(`mentions ${quoteList(brands)}`);
  if (primaryLink) parts.push(`link "${primaryLink}"`);
  const requestSnippets = [...sensitiveSnippets, ...paymentSnippets];
  if (requestSnippets.length > 0) parts.push(`request ${quoteList(requestSnippets)}`);
  const primary = categories[0] ?? 'prize-loan-job';
  return {
    ruleId: 'PK-004',
    title: `Local scam pattern: ${labels.join(', ')}`,
    points: 20,
    evidence: `${parts.join('; ')}.`,
    origin: 'RULE MATCH',
    category: 'scam',
    reasons: LOCAL_SCAM_REASONS[primary],
  };
}

function pk005Draft(match: PrizeClaimMatch): DraftFinding {
  const claims = quoteList(match.claims.map((hit) => hit.raw));
  const amounts = quoteList(match.amounts);
  const actions = quoteList(match.actions.map((hit) => hit.raw));
  return {
    ruleId: 'PK-005',
    title: 'Prize or money claim without a link',
    points: 25,
    evidence: `Prize/money claim pattern: claim words ${claims}; amount ${amounts}; call-to-action ${actions}.`,
    origin: 'RULE MATCH',
    category: 'scam',
    reasons: {
      roman:
        'Inam ya paisay ka dawa (amount aur claim/click ke sath) hai magar bharosemand link nahi — ehtiyat karein.',
      en: 'A prize or money claim with an amount and a call-to-action appears without a trusted link — be careful.',
      ur: 'انعام یا پیسے کا دعویٰ (رقم اور claim/click کے ساتھ) ہے مگر قابلِ اعتماد لنک نہیں — احتیاط کریں۔',
    },
  };
}

interface Url001Info {
  raw: string;
  kind: 'credentials' | 'raw-ip';
  host: string;
}

function url001Draft(items: Url001Info[]): DraftFinding[] {
  return items.map((item) => {
    let evidence: string;
    let reason: LocalizedText;
    if (item.kind === 'credentials') {
      evidence = `URL "${item.raw}" contains embedded credentials (username/password) before the host.`;
      reason = {
        roman: 'URL mein username/password mojood hai — aisa link kabhi bharosemand nahi hota.',
        en: 'The URL contains embedded username/password credentials — never trust such a link.',
        ur: 'URL میں یوزر نیم/پاس ورڈ موجود ہے — ایسا لنک کبھی قابلِ اعتماد نہیں ہوتا۔',
      };
    } else {
      evidence = `URL "${item.raw}" uses raw IP host "${item.host}" instead of a domain name.`;
      reason = {
        roman: `Link seedha raw IP address "${item.host}" par jata hai, kisi trusted domain par nahi.`,
        en: `The link points straight to a raw IP address "${item.host}" instead of a trusted domain.`,
        ur: `لنک کسی قابلِ اعتماد ڈومین کے بجائے براہِ راست خام IP ایڈریس "${item.host}" پر جاتا ہے۔`,
      };
    }
    return {
      ruleId: 'URL-001',
      title: 'URL with credentials or a raw IP host',
      points: 15,
      evidence,
      origin: 'RULE MATCH',
      category: 'url',
      reasons: reason,
    };
  });
}

function skippedDns(domain: string, reason: string): DnsDomainResult {
  const record = skippedRecord(reason);
  return { domain, a: record, mx: record, txt: record, dmarc: record };
}

function unavailableDns(domain: string, error: string): DnsDomainResult {
  const record: DnsRecordResult = { status: 'unavailable', answers: [], error };
  return { domain, a: record, mx: record, txt: record, dmarc: record };
}

async function safeLookupDomain(
  lookup: (domain: string) => Promise<DnsDomainResult>,
  domain: string,
): Promise<DnsDomainResult> {
  try {
    return await lookup(domain);
  } catch (error) {
    return unavailableDns(domain, error instanceof Error ? error.message : 'DNS lookup failed');
  }
}

async function safeLookupRdap(
  lookup: (domain: string) => Promise<RdapResult>,
  domain: string,
): Promise<RdapResult> {
  try {
    return await lookup(domain);
  } catch (error) {
    return {
      domain,
      status: 'unavailable',
      error: error instanceof Error ? error.message : 'RDAP lookup failed',
    };
  }
}

function domainReasons(signal: ReturnType<typeof detectDomainSignals>[number]): LocalizedText {
  switch (signal.ruleId) {
    case 'DOM-001':
      return {
        roman: 'Domain mein chhupay hue nakli huroof hain (punycode)',
        en: 'The domain contains hidden look-alike characters (punycode).',
        ur: 'ڈومین میں چھپے ہوئے نقلی حروف ہیں (punycode)۔',
      };
    case 'DOM-002':
      return {
        roman: `Domain label "${signal.label}" random lagta hai (entropy ${signal.entropy}, length ${signal.length}).`,
        en: `The domain label "${signal.label}" looks random (Shannon entropy ${signal.entropy}, length ${signal.length}).`,
        ur: `ڈومین لیبل "${signal.label}" بے ترتیب لگتا ہے (entropy ${signal.entropy}، لمبائی ${signal.length})۔`,
      };
    case 'DOM-003':
      return {
        roman: `Domain "${signal.host}" mein ${signal.depth} subdomain levels hain (had 4 hai) — asli site chhupi hui hai.`,
        en: `The host "${signal.host}" has ${signal.depth} subdomain levels (threshold 4), which can hide the real site.`,
        ur: `ہوسٹ "${signal.host}" میں ${signal.depth} سب ڈومین لیولز ہیں (حد 4 ہے) جو اصل سائٹ کو چھپا سکتے ہیں۔`,
      };
    case 'DOM-004':
      return {
        roman: `TLD ".${signal.tld}" aksar phishing mein use hota hai.`,
        en: `The ".${signal.tld}" TLD is commonly abused in phishing.`,
        ur: `مشکوک TLD (${signal.tld}) اکثر فشنگ میں استعمال ہوتی ہے۔`,
      };
  }
}

const DOMAIN_TITLES: Record<string, string> = {
  'DOM-001': 'Punycode label in domain',
  'DOM-002': 'High-entropy domain label',
  'DOM-003': 'Deep subdomain chain',
  'DOM-004': 'Suspicious TLD',
};

/** Run the deterministic + live analysis pipeline on untrusted text. */
export async function analyzeInput(raw: string, options: AnalyzeOptions = {}): Promise<AnalysisResult> {
  const prepared = prepareInput(raw);
  const text = prepared.text;
  const inputKind = classifyInput(text);
  const simulated = Boolean(options.simulated);
  const nowMs = options.now ?? Date.now();
  const extraction = extractIndicators(text, inputKind);
  const drafts: DraftFinding[] = [];

  // ---- PK-001: brand lookalikes, one finding per domain --------------------
  const brandLookalikes = new Set<string>();
  for (const domain of extraction.domains) {
    const registrable = getRegistrableDomain(domain);
    if (OFFICIAL_DOMAINS.has(registrable)) continue;
    const matchingUrls = extraction.urls.filter((item) => item.host === domain);
    const domainRaw = extraction.domainRaw[domain] ?? domain;
    const hit = detectBrandLookalike(domain, domainRaw, matchingUrls);
    if (!hit) continue;
    brandLookalikes.add(domain);
    const sourceRaw = hit.where === 'path' ? hit.sourceRaw : domainRaw;
    drafts.push(pk001Draft(hit, sourceRaw));
  }

  // Message prose with links/domains/IPs masked (same indices, spaces only).
  const prose = messageProse(text, extraction);

  // ---- PK-002: lure + link / sensitive request; OTP/PIN alone +25 ----------
  const lures = detectLureLanguage(text);
  const requests = detectSensitiveRequests(text);
  const primaryLink =
    extraction.urls[0]?.raw ?? extraction.standaloneDomains[0]?.raw ?? null;
  // A bare word "link"/"lnk" without a real URL counts as a link request.
  const linkWord = detectLinkWord(prose);
  const hasLink = Boolean(primaryLink) || Boolean(linkWord);
  const pk002 = pk002Draft(lures, requests, hasLink, primaryLink, linkWord);
  if (pk002) drafts.push(pk002);

  // ---- PK-003: shortener / raw-IP link inside a text message with PK-002 ----
  if (pk002 && (inputKind === 'MESSAGE' || inputKind === 'LOG')) {
    const shortLinks = extraction.urls
      .filter(
        (item) =>
          !item.isIpHost && SHORTENER_DOMAINS.has(getRegistrableDomain(item.host)),
      )
      .map((item) => item.raw);
    const rawIpLinks = [
      ...extraction.urls.filter((item) => item.isIpHost).map((item) => item.raw),
      ...extraction.ips.map((item) => item.raw),
    ];
    const uniqueShort = Array.from(new Set(shortLinks));
    const uniqueIp = Array.from(new Set(rawIpLinks));
    if (uniqueShort.length > 0 || uniqueIp.length > 0) {
      const parts: string[] = [];
      if (uniqueShort.length) parts.push(`link shortener: ${quoteList(uniqueShort)}`);
      if (uniqueIp.length) parts.push(`raw-IP link: ${quoteList(uniqueIp)}`);
      const firstLink = uniqueShort[0] ?? uniqueIp[0] ?? '';
      drafts.push({
        ruleId: 'PK-003',
        title: 'Link shortener or raw-IP link inside a lure message',
        points: 15,
        evidence: `PK-002 matched and the message contains ${parts.join('; ')}.`,
        origin: 'RULE MATCH',
        category: 'shortener',
        reasons: {
          roman: `Message mein short link ya raw-IP link ("${firstLink}") hai jo asli destination chhupa sakta hai.`,
          en: `The message contains a link shortener or raw-IP link ("${firstLink}") that can hide the real destination.`,
          ur: `پیغام میں شارٹ لنک یا خام IP لنک ("${firstLink}") ہے جو اصل منزل چھپا سکتا ہے۔`,
        },
      });
    }
  }

  // ---- PK-004: local scam pattern + link / sensitive or payment request ----
  if (inputKind === 'MESSAGE' || inputKind === 'LOG') {
    const scamMatches = detectLocalScamPatterns(prose);
    const paymentRequests = detectPaymentRequests(prose);
    const hasLinkForScam =
      extraction.urls.length > 0 || extraction.standaloneDomains.length > 0 || extraction.ips.length > 0;
    if (
      scamMatches.length > 0 &&
      (hasLinkForScam || requests.length > 0 || paymentRequests.length > 0)
    ) {
      const scamLink =
        extraction.urls[0]?.raw ??
        extraction.standaloneDomains[0]?.raw ??
        extraction.ips[0]?.raw ??
        null;
      drafts.push(
        pk004Draft(
          scamMatches,
          scamLink,
          requests.map((request) => request.snippet),
          paymentRequests,
        ),
      );
    }
  }

  // ---- PK-005: prize/money claim + amount + call-to-action ----------------
  const prizeClaim = detectPrizeClaimPattern(prose);
  if (prizeClaim) drafts.push(pk005Draft(prizeClaim));

  // ---- DOM-001..DOM-004: per-domain structural rules -----------------------
  for (const domain of extraction.domains) {
    for (const signal of detectDomainSignals(domain)) {
      drafts.push({
        ruleId: signal.ruleId,
        title: DOMAIN_TITLES[signal.ruleId] ?? signal.ruleId,
        points: signal.points,
        evidence: signal.evidence,
        origin: 'RULE MATCH',
        category: 'domain',
        reasons: domainReasons(signal),
      });
    }
  }

  // ---- URL-001: credentials in a URL or a raw IP host ------------------------
  const url001Items: Url001Info[] = [];
  for (const item of extraction.urls) {
    const hasCreds = Boolean(item.url.username || item.url.password);
    const isRawIp = item.isIpHost;
    if (!hasCreds && !isRawIp) continue;
    const host = stripIpBrackets(item.url.hostname);
    if (hasCreds) url001Items.push({ raw: item.raw, host, kind: 'credentials' });
    if (isRawIp) url001Items.push({ raw: item.raw, host, kind: 'raw-ip' });
  }
  for (const ip of extraction.ips) {
    url001Items.push({ raw: ip.raw, host: stripIpBrackets(ip.raw), kind: 'raw-ip' });
  }
  // De-duplicate identical URL/IP evidence while keeping first-seen order.
  const seenUrl001 = new Set<string>();
  const uniqueUrl001 = url001Items.filter((item) => {
    const key = `${item.kind}:${item.raw}`;
    if (seenUrl001.has(key)) return false;
    seenUrl001.add(key);
    return true;
  });
  for (const draft of url001Draft(uniqueUrl001)) drafts.push(draft);

  // ---- Live lookups: DoH + RDAP for at most 3 domains, all in parallel ------
  const domainsForLookup = extraction.domains;
  const dnsLookup =
    options.lookupDomain ?? ((domain: string) => lookupDomainDns(domain, { fetcher: options.fetcher }));
  const rdapLookup =
    options.lookupRdap ??
    ((domain: string) => lookupRdap(domain, { fetcher: options.rdapFetcher }));

  const liveResults = await Promise.all(
    domainsForLookup.map(async (domain, index) => {
      if (index >= MAX_DNS_DOMAINS) {
        return {
          dns: skippedDns(domain, `DNS lookup limit: first ${MAX_DNS_DOMAINS} domains only`),
          rdap: { domain, status: 'skipped' as const, error: `RDAP lookup limit: first ${MAX_DNS_DOMAINS} domains only` },
        };
      }
      const [dns, rdap] = await Promise.all([
        safeLookupDomain(dnsLookup, domain),
        safeLookupRdap(rdapLookup, domain),
      ]);
      return { dns, rdap };
    }),
  );
  const dnsResults = liveResults.map((entry) => entry.dns);
  const rdapResults = liveResults.map((entry) => entry.rdap);

  // ---- DNS-001, DNS-002 and zero-point DNS observations ----------------------
  for (const dns of dnsResults) {
    const lookalike = brandLookalikes.has(dns.domain);

    if (dns.a.status === 'nxdomain') {
      drafts.push({
        ruleId: 'DNS-001',
        title: 'Domain does not resolve (NXDOMAIN)',
        points: 10,
        evidence: `Live DoH A query for "${dns.domain}" returned NXDOMAIN (${providerLabel(dns.a.provider)}).`,
        origin: 'LIVE SIGNAL',
        category: 'dns',
        reasons: {
          roman: 'Yeh domain internet par maujood nahi',
          en: 'This domain does not exist on the internet.',
          ur: 'یہ ڈومین انٹرنیٹ پر موجود نہیں۔',
        },
      });
    }

    const mxTxtDmarcDefinitive =
      isDefinitive(dns.mx) && isDefinitive(dns.txt) && isDefinitive(dns.dmarc);
    const noMailAuth =
      dns.mx.answers.length === 0 &&
      !hasSpfRecord(dns.txt) &&
      !hasDmarcRecord(dns.dmarc);
    // DNS-002 is about a resolving lookalike that has no mail authentication.
    // An NXDOMAIN domain is already reported by DNS-001, not counted twice.
    if (lookalike && hasARecord(dns.a) && mxTxtDmarcDefinitive && noMailAuth) {
      drafts.push({
        ruleId: 'DNS-002',
        title: 'Lookalike domain has no MX, SPF or DMARC records',
        points: 10,
        evidence: `Lookalike domain "${dns.domain}" has no MX, SPF or DMARC records: MX records 0, SPF (TXT v=spf1) none, DMARC (_dmarc TXT v=DMARC1) none (live DoH: ${providersUsed([dns.mx, dns.txt, dns.dmarc])}).`,
        origin: 'LIVE SIGNAL',
        category: 'dns',
        reasons: {
          roman: `Lookalike domain "${dns.domain}" ke paas MX, SPF ya DMARC records nahi hain (live DNS) — is ka professional email setup nahi hai.`,
          en: `The lookalike domain "${dns.domain}" has no MX, SPF or DMARC records (live DNS) — it has no professional email setup.`,
          ur: `لُک ایلک ڈومین "${dns.domain}" کے پاس MX، SPF یا DMARC ریکارڈز نہیں (لائیو DNS) — اس کا پیشہ ورانہ ای میل سیٹ اپ نہیں ہے۔`,
        },
      });
    }

    if (hasARecord(dns.a)) {
      const shown = dns.a.answers.slice(0, 3).join(', ');
      const more = dns.a.answers.length > 3 ? ` +${dns.a.answers.length - 3} more` : '';
      drafts.push({
        ruleId: 'DNS-000',
        title: 'Domain resolves in live DNS',
        points: 0,
        evidence: `Live DoH A query for "${dns.domain}" returned ${dns.a.answers.length} record(s): ${shown}${more} (${providerLabel(dns.a.provider)}).`,
        origin: 'LIVE SIGNAL',
        category: 'observation',
        reasons: {
          roman: `Live DNS: "${dns.domain}" resolve ho raha hai (A record mila).`,
          en: `Live DNS: "${dns.domain}" resolves normally (an A record was returned).`,
          ur: `لائیو DNS: "${dns.domain}" عام طور پر حل ہوتا ہے (A ریکارڈ ملا)۔`,
        },
      });
    }

    const unavailableRecords: { name: string; record: DnsRecordResult }[] = [
      { name: 'A', record: dns.a },
      { name: 'MX', record: dns.mx },
      { name: 'TXT', record: dns.txt },
      { name: '_dmarc', record: dns.dmarc },
    ].filter((entry) => entry.record.status === 'unavailable');
    const relevantOutage =
      dns.a.status === 'unavailable' ||
      (lookalike &&
        [dns.mx, dns.txt, dns.dmarc].some((record) => record.status === 'unavailable'));
    if (relevantOutage && unavailableRecords.length > 0) {
      const details = unavailableRecords
        .map((entry) => `${entry.name}: ${entry.record.error ?? 'unavailable'}`)
        .join('; ');
      drafts.push({
        ruleId: 'DNS-ERR',
        title: 'Live DNS check unavailable',
        points: 0,
        evidence: `Live DNS check for "${dns.domain}" was unavailable (${details}). No DNS rule was applied and no result was guessed.`,
        origin: 'RULE MATCH',
        category: 'observation',
        reasons: {
          roman: 'DNS check abhi available nahi, baaqi rules chal gaye',
          en: 'DNS check is not available right now; the other rules still ran.',
          ur: 'DNS چیک ابھی دستیاب نہیں، باقی اصول چل گئے۔',
        },
      });
    }
  }

  // ---- DOM-005: RDAP domain age under 30 days --------------------------------
  for (const rdap of rdapResults) {
    if (rdap.status !== 'ok' || typeof rdap.ageDays !== 'number') continue;
    if (rdap.ageDays >= 30) continue;
    const age = rdap.ageDays;
    const datePart = rdap.registeredAt
      ? `RDAP registration date ${rdap.registeredAt} for "${rdap.domain}" is ${age} day(s) old`
      : `RDAP reports "${rdap.domain}" is ${age} day(s) old`;
    drafts.push({
      ruleId: 'DOM-005',
      title: 'Newly registered domain (under 30 days)',
      points: 20,
      evidence: `${datePart} at check time (threshold: under 30 days; source: registry RDAP found through the IANA bootstrap, via /api/rdap).`,
      origin: 'LIVE SIGNAL',
      category: 'domain',
      reasons: {
        roman: `Domain "${rdap.domain}" sirf ${age} din purana hai (RDAP) — naya domain bara risk hota hai.`,
        en: `The domain "${rdap.domain}" was registered only ${age} day(s) ago (RDAP) — newly registered domains carry higher risk.`,
        ur: `ڈومین "${rdap.domain}" صرف ${age} دن پرانا ہے (RDAP) — نیا ڈومین بڑا خطرہ ہوتا ہے۔`,
      },
    });
  }

  // ---- COR-001: two or more scoring rule categories fired --------------------
  const scoringCategories: Exclude<FindingCategory, 'observation' | 'correlation'>[] = [];
  const rulesByCategory = new Map<string, RuleId[]>();
  for (const draft of drafts) {
    if (draft.points <= 0) continue;
    if (draft.category === 'observation' || draft.category === 'correlation') continue;
    if (!scoringCategories.includes(draft.category)) scoringCategories.push(draft.category);
    const list = rulesByCategory.get(draft.category) ?? [];
    if (!list.includes(draft.ruleId)) list.push(draft.ruleId);
    rulesByCategory.set(draft.category, list);
  }
  if (scoringCategories.length >= 2) {
    const evidenceParts = scoringCategories.map((category) => {
      const label = CATEGORY_LABELS[category];
      return `${label.en} (${(rulesByCategory.get(category) ?? []).join(', ')})`;
    });
    const romanCats = scoringCategories.map((category) => CATEGORY_LABELS[category].roman).join(', ');
    const enCats = scoringCategories.map((category) => CATEGORY_LABELS[category].en).join(', ');
    const urCats = scoringCategories.map((category) => CATEGORY_LABELS[category].ur).join('، ');
    drafts.push({
      ruleId: 'COR-001',
      title: 'Multiple independent rule categories fired',
      points: 10,
      evidence: `${scoringCategories.length} rule categories fired: ${evidenceParts.join('; ')}.`,
      origin: 'RULE MATCH',
      category: 'correlation',
      reasons: {
        roman: `${scoringCategories.length} alag rule categories ne ek sath signal diya: ${romanCats}.`,
        en: `${scoringCategories.length} independent rule categories fired together: ${enCats}.`,
        ur: `${scoringCategories.length} الگ رول کیٹیگریز نے ایک ساتھ اشارہ دیا: ${urCats}۔`,
      },
    });
  }

  // ---- Zero-point observations for a complete 2-3 reason verdict -------------
  const distinctScoringRules = new Set(drafts.filter((d) => d.points > 0).map((d) => d.ruleId));
  const hasLinkDomainOrIp =
    extraction.urls.length > 0 || extraction.standaloneDomains.length > 0 || extraction.ips.length > 0;
  const safeHint =
    inputKind === 'MESSAGE' && !hasLinkDomainOrIp && distinctScoringRules.size === 0
      ? SAFE_NO_LINK_HINT
      : undefined;
  if (distinctScoringRules.size < 2) {
    const matched = Array.from(distinctScoringRules);
    drafts.push({
      ruleId: 'SAFE-001',
      title: matched.length === 0 ? 'No scoring rule matched' : 'No other scoring rule matched',
      points: 0,
      evidence:
        matched.length === 0
          ? 'No scoring rule matched. Rules checked: PK-001, PK-002, PK-003, PK-004, PK-005, DOM-001, DOM-002, DOM-003, DOM-004, DOM-005, URL-001, DNS-001, DNS-002.'
          : `Only ${matched.join(', ')} matched; no other scoring rule fired.`,
      origin: 'RULE MATCH',
      category: 'observation',
      reasons: {
        roman: matched.length === 0 ? 'Koi scoring rule match nahi hua.' : 'Mazeed koi scoring rule match nahi hua.',
        en: matched.length === 0 ? 'No scoring rule matched this input.' : 'No other scoring rule matched.',
        ur: matched.length === 0 ? 'کوئی اسکورنگ رول میچ نہیں ہوا۔' : 'مزید کوئی اسکورنگ رول میچ نہیں ہوا۔',
      },
    });
  }
  if (!hasLinkDomainOrIp) {
    const extractedParts: string[] = [];
    if (extraction.phones.length) extractedParts.push(`${extraction.phones.length} phone number(s)`);
    if (extraction.cnics.length) extractedParts.push(`${extraction.cnics.length} CNIC(s)`);
    const baseEvidence =
      extractedParts.length > 0
        ? `No URL, domain or IP indicator was found. Extracted instead: ${extractedParts.join(', ')}.`
        : 'No URL, domain, IP, phone or CNIC indicator was found in the input.';
    drafts.push({
      ruleId: 'SAFE-002',
      title: 'No link, domain or IP found',
      points: 0,
      evidence: safeHint
        ? `${baseEvidence} Hint: ${safeHint.roman} / ${safeHint.en}`
        : baseEvidence,
      origin: 'RULE MATCH',
      category: 'observation',
      reasons: safeHint ?? {
        roman: 'Input mein koi link, domain ya IP nahi mila.',
        en: 'No link, domain or IP was found in the input.',
        ur: 'ان پٹ میں کوئی لنک، ڈومین یا IP نہیں ملا۔',
      },
    });
  }

  // ---- Order, id, provenance, score, reasons ---------------------------------
  const scoreDrafts = SCORING_ORDER.flatMap((ruleId) =>
    drafts.filter((draft) => draft.ruleId === ruleId && draft.points > 0),
  );
  const observationDrafts = OBSERVATION_ORDER.flatMap((ruleId) =>
    drafts.filter((draft) => draft.ruleId === ruleId && draft.points === 0),
  );
  const orderedDrafts = [...scoreDrafts, ...observationDrafts];

  const effectiveProvenance = (origin: Origin): 'LIVE SIGNAL' | 'RULE MATCH' | 'SIMULATED' =>
    simulated ? 'SIMULATED' : origin;

  const findings: Finding[] = orderedDrafts.map((draft, index) => ({
    id: `F-${String(index + 1).padStart(2, '0')}`,
    ruleId: draft.ruleId,
    title: draft.title,
    points: draft.points,
    evidence: draft.evidence,
    provenance: effectiveProvenance(draft.origin),
    origin: draft.origin,
    category: draft.category,
    reasons: draft.reasons,
  }));

  const scoringFindings = findings.filter((finding) => finding.points > 0);
  const rawScore = scoringFindings.reduce((sum, finding) => sum + finding.points, 0);
  const score = clampScore(rawScore);
  // DANGEROUS requires a strong finding as well as score >= 50. Otherwise the
  // verdict is capped at SUSPICIOUS (DNS-001 or raw-IP alone can never make it
  // DANGEROUS by itself).
  const hasStrongFinding =
    findings.some((finding) => finding.ruleId === 'PK-001') ||
    findings.some((finding) => finding.ruleId === 'PK-002') ||
    findings.some(
      (finding) => finding.ruleId === 'URL-001' && /embedded credentials/i.test(finding.evidence),
    ) ||
    extraction.domains.some(
      (domain) =>
        brandLookalikes.has(domain) &&
        findings.some(
          (finding) =>
            finding.ruleId === 'DOM-001' && finding.evidence.includes(`"${domain}"`),
        ),
    );
  const thresholdVerdict = scoreToVerdict(score);
  const verdict: Verdict =
    thresholdVerdict === 'DANGEROUS' && !hasStrongFinding ? 'SUSPICIOUS' : thresholdVerdict;

  // Pick 2-3 reasons, each traced to a finding id. Scoring rules first (one per
  // rule id), then zero-point observations only when needed.
  const chosenForReasons: Finding[] = [];
  const seenReasonRules = new Set<RuleId>();
  for (const finding of scoringFindings) {
    if (chosenForReasons.length >= 3) break;
    if (seenReasonRules.has(finding.ruleId)) continue;
    seenReasonRules.add(finding.ruleId);
    chosenForReasons.push(finding);
  }
  if (chosenForReasons.length < 2) {
    for (const finding of findings.filter((item) => item.points === 0)) {
      if (chosenForReasons.length >= 2) break;
      if (seenReasonRules.has(finding.ruleId)) continue;
      seenReasonRules.add(finding.ruleId);
      chosenForReasons.push(finding);
    }
  }
  const reasons: Reason[] = chosenForReasons.map((finding) => ({
    findingId: finding.id,
    ruleId: finding.ruleId,
    points: finding.points,
    provenance: finding.provenance,
    text: finding.reasons,
  }));

  const hasLive = findings.some((finding) => finding.origin === 'LIVE SIGNAL');
  const provenance = simulated ? 'SIMULATED' : hasLive ? 'LIVE SIGNAL' : 'RULE MATCH';
  const createdAt = options.createdAt ?? new Date(nowMs).toISOString();
  const fallbackId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `mhz-${nowMs}-${Math.random().toString(36).slice(2, 10)}`;

  return {
    id: options.id ?? `mhz-${fallbackId}`,
    createdAt,
    inputKind,
    text,
    inputBytes: prepared.inputBytes,
    truncated: prepared.truncated,
    score,
    rawScore,
    verdict,
    findings,
    scoringFindings,
    reasons,
    advice: ADVICE[verdict],
    headline: HEADLINES[verdict],
    indicators: extraction.indicators,
    dns: dnsResults,
    rdap: rdapResults,
    simulated,
    provenance,
    ...(safeHint ? { safeHint } : {}),
  };
}
