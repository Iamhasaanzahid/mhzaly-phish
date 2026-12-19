export interface Brand {
  name: string;
  officialDomains: string[];
}

/**
 * Documented array of official domains for every local brand we protect.
 * PK-001 never fires on these registrable domains (or their subdomains).
 * Sources: the brands' public websites, checked manually. Keep this list
 * conservative: an official domain missing here causes a false positive, so
 * only add a domain when the brand actually operates it.
 */
export const BRANDS: Brand[] = [
  { name: 'jazzcash', officialDomains: ['jazzcash.com.pk'] },
  { name: 'easypaisa', officialDomains: ['easypaisa.com.pk'] },
  { name: 'hbl', officialDomains: ['hbl.com', 'hbl.com.pk'] },
  { name: 'ubl', officialDomains: ['ubl.com.pk'] },
  { name: 'mcb', officialDomains: ['mcb.com.pk'] },
  { name: 'meezan', officialDomains: ['meezanbank.com'] },
  { name: 'allied', officialDomains: ['alliedbank.com.pk'] },
  { name: 'alfalah', officialDomains: ['bankalfalah.com'] },
  { name: 'faysalbank', officialDomains: ['faysalbank.com'] },
  { name: 'nadra', officialDomains: ['nadra.gov.pk'] },
  { name: 'fbr', officialDomains: ['fbr.gov.pk'] },
  { name: 'pta', officialDomains: ['pta.gov.pk'] },
  { name: 'bisp', officialDomains: ['bisp.gov.pk'] },
  { name: 'ehsaas', officialDomains: ['ehsaas.gov.pk'] },
  { name: 'daraz', officialDomains: ['daraz.pk'] },
  { name: 'jazz', officialDomains: ['jazz.com.pk'] },
  { name: 'telenor', officialDomains: ['telenor.com.pk'] },
  { name: 'zong', officialDomains: ['zong.com.pk'] },
  { name: 'ufone', officialDomains: ['ufone.com.pk'] },
  { name: 'sadapay', officialDomains: ['sadapay.pk'] },
  { name: 'nayapay', officialDomains: ['nayapay.pk'] },
  { name: 'pakpost', officialDomains: ['pakpost.gov.pk'] },
  { name: 'nbp', officialDomains: ['nbp.com.pk'] },
  // PK-004 local scam-pattern brand tokens. An official domain is listed ONLY
  // where we are certain which registrable domain the brand operates; those
  // brands participate in PK-001 lookalike detection and their official domains
  // are never flagged. Brands with `officialDomains: []` are token-only: they
  // are matched inside message text for PK-004 together with lure language and
  // a link/request, and NEVER flag a domain by themselves.
  { name: 'tcs', officialDomains: ['tcsexpress.com'] },
  { name: 'leopards', officialDomains: [] },
  { name: 'k-electric', officialDomains: [] },
  { name: 'lesco', officialDomains: [] },
  { name: 'sngpl', officialDomains: [] },
  { name: 'careem', officialDomains: ['careem.com'] },
  { name: 'foodpanda', officialDomains: ['foodpanda.pk'] },
  { name: 'ptcl', officialDomains: ['ptcl.com.pk'] },
  { name: 'nayatel', officialDomains: [] },
];

/**
 * Documented brand tokens used by PK-004 local scam patterns (all of the
 * PK-004 brands above). Kept explicit so the keyword coverage is auditable.
 */
export const SCAM_BRAND_TOKENS: readonly string[] = [
  'tcs',
  'leopards',
  'k-electric',
  'lesco',
  'sngpl',
  'careem',
  'foodpanda',
  'ptcl',
  'nayatel',
];

export const OFFICIAL_DOMAINS: ReadonlySet<string> = new Set(
  BRANDS.flatMap((brand) => brand.officialDomains),
);

export function findBrandOfficialDomains(registrableDomain: string): string[] {
  return BRANDS.filter((brand) => brand.officialDomains.includes(registrableDomain)).flatMap(
    (brand) => brand.officialDomains,
  );
}

/**
 * Suspicious TLDs (abused disproportionately in phishing). Documented here and
 * in the README. The .pk family is handled separately and is NEVER suspicious.
 */
export const SUSPICIOUS_TLDS: ReadonlySet<string> = new Set([
  'xyz', 'top', 'club', 'online', 'site', 'website', 'live', 'life', 'world', 'today',
  'icu', 'vip', 'buzz', 'monster', 'quest', 'rest', 'cfd', 'sbs', 'cf', 'click', 'link',
  'info', 'tech', 'store', 'shop', 'pro', 'work', 'support', 'help', 'win', 'bid', 'loan',
  'mom', 'dad', 'stream', 'download', 'racing', 'review', 'country', 'kim', 'men', 'gq',
  'ml', 'ga', 'tk', 'fit', 'cam', 'rocks', 'ink', 'pub', 'bar', 'best', 'cool', 'fun',
  'space', 'digital', 'agency', 'email', 'group', 'network', 'solutions', 'services',
  'zone', 'credit', 'finance', 'loans', 'creditcard', 'xin', 'wang', 'trade', 'party',
  'science', 'cricket', 'faith', 'accountant', 'lawyer', 'date', 'racing', 'mom', 'dad',
  'zip', 'mov', 'py', 'sh', 'lol', 'makeup', 'skin', 'hair', 'beauty', 'recipes', 'pics',
  'photo', 'photos', 'sexy', 'tattoo', 'casino', 'poker', 'bet', 'bingo', 'gamble',
]);

/** The .pk family that must never be treated as a suspicious TLD. */
export const PK_TLD_FAMILY: ReadonlySet<string> = new Set([
  'pk', 'com.pk', 'gov.pk', 'edu.pk', 'org.pk', 'net.pk',
]);

/** Common link shorteners. Matched against the registrable domain. */
export const SHORTENER_DOMAINS: ReadonlySet<string> = new Set([
  'bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'cutt.ly', 'is.gd', 'rb.gy', 'shorturl.at',
]);
// Note: wa.me is an official WhatsApp click-to-chat domain, NOT a shortener.
