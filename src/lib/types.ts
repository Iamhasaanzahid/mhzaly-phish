export type InputKind = 'URL' | 'DOMAIN' | 'IP' | 'MESSAGE' | 'LOG';
export type Verdict = 'SAFE' | 'SUSPICIOUS' | 'DANGEROUS';
export type Provenance = 'LIVE SIGNAL' | 'RULE MATCH' | 'SIMULATED';
export type Origin = 'LIVE SIGNAL' | 'RULE MATCH';
export type Language = 'roman' | 'urdu' | 'english';

export type RuleId =
  | 'PK-001'
  | 'PK-002'
  | 'PK-003'
  | 'PK-004'
  | 'PK-005'
  | 'DOM-001'
  | 'DOM-002'
  | 'DOM-003'
  | 'DOM-004'
  | 'DOM-005'
  | 'URL-001'
  | 'DNS-001'
  | 'DNS-002'
  | 'COR-001'
  | 'DNS-000'
  | 'DNS-ERR'
  | 'SAFE-001'
  | 'SAFE-002';

export type FindingCategory =
  | 'brand'
  | 'lure'
  | 'shortener'
  | 'scam'
  | 'domain'
  | 'url'
  | 'dns'
  | 'correlation'
  | 'observation';

export interface LocalizedText {
  roman: string;
  en: string;
  ur: string;
}

export interface Finding {
  /** Stable id inside one result, e.g. F-01. Used to trace reasons to findings. */
  id: string;
  ruleId: RuleId;
  title: string;
  /** Points added by this finding. Zero for transparency observations. */
  points: number;
  /** Exact evidence text: a substring of the input, or an exact live-check observation. */
  evidence: string;
  /** Provenance tag shown in the ledger. SIMULATED for scripted demo runs. */
  provenance: Provenance;
  /** What actually produced this finding: a deterministic rule or a live DNS/RDAP lookup. */
  origin: Origin;
  category: FindingCategory;
  reasons: LocalizedText;
}

export type IndicatorType = 'url' | 'domain' | 'ip' | 'phone' | 'cnic';

export interface Indicator {
  type: IndicatorType;
  /** Exact matched text from the cleaned input. */
  value: string;
  /** Normalised form (lowercase host / compact digits) used for checks. */
  normalized: string;
}

export type DnsStatus = 'ok' | 'nxdomain' | 'unavailable' | 'skipped';
export type DohProvider = 'cloudflare' | 'google';

export interface DnsAnswer {
  data: string;
  type?: number;
  TTL?: number;
}

export interface DnsRecordResult {
  status: DnsStatus;
  answers: string[];
  provider?: DohProvider;
  error?: string;
}

export interface DnsDomainResult {
  domain: string;
  a: DnsRecordResult;
  mx: DnsRecordResult;
  txt: DnsRecordResult;
  dmarc: DnsRecordResult;
}

export interface RdapResult {
  domain: string;
  status: 'ok' | 'not_available' | 'unavailable' | 'skipped';
  /** Whole days since registration, only present when status is ok. */
  ageDays?: number;
  registeredAt?: string;
  registrar?: string;
  error?: string;
}

export interface Reason {
  findingId: string;
  ruleId: RuleId;
  points: number;
  provenance: Provenance;
  text: LocalizedText;
}

export interface AnalysisResult {
  /** Unique id for history/dedupe. */
  id: string;
  createdAt: string;
  inputKind: InputKind;
  /** Normalised + capped input used for every check and evidence snippet. */
  text: string;
  inputBytes: number;
  truncated: boolean;
  score: number;
  rawScore: number;
  verdict: Verdict;
  /** Every ledger row, scoring and zero-point observations, in display order. */
  findings: Finding[];
  scoringFindings: Finding[];
  reasons: Reason[];
  advice: LocalizedText;
  headline: LocalizedText;
  indicators: Indicator[];
  dns: DnsDomainResult[];
  rdap: RdapResult[];
  simulated: boolean;
  /** Overall provenance of the result. SIMULATED wins for scripted demos. */
  provenance: Provenance;
  /** Honest zero-point hint for a no-link, no-rule MESSAGE (SAFE). */
  safeHint?: LocalizedText;
}

export interface ExtractedUrl {
  raw: string;
  start: number;
  end: number;
  url: URL;
  host: string;
  rawHost: string;
  isIpHost: boolean;
  hadScheme: boolean;
}

export interface ExtractedCnic {
  raw: string;
  start: number;
  end: number;
  normalized: string;
}

export interface ExtractedPhone {
  raw: string;
  start: number;
  end: number;
  normalized: string;
}

export interface ExtractedIp {
  raw: string;
  start: number;
  end: number;
}

export interface Extraction {
  urls: ExtractedUrl[];
  domains: string[];
  /** raw host text for each normalised domain, first occurrence wins. */
  domainRaw: Record<string, string>;
  standaloneDomains: { raw: string; domain: string }[];
  ips: ExtractedIp[];
  phones: ExtractedPhone[];
  cnics: ExtractedCnic[];
  indicators: Indicator[];
}
