import type { RuleId, Verdict } from '../src/lib/types';

/**
 * Test fixtures. Every fixture is marked "Sample" and is never presented as
 * real user data. Trap hostnames use RFC 2606 reserved domains (.example) so
 * they are non-resolving; the baseline entries are the documented safe
 * reference domains from the product spec. DNS is mocked in tests.
 */
export interface Fixture {
  id: string;
  label: string;
  /** Explicit Sample marker required for every fixture. */
  tag: 'Sample';
  input: string;
  expectedVerdict: Verdict | Verdict[];
  /** Exact scoring rule IDs expected, in the order analyze.ts emits them. */
  expectedRuleIds: RuleId[];
  /** Raw point total of the scoring findings (no clamp needed for these). */
  expectedPoints: number;
  note?: string;
}

export const FIXTURES: Fixture[] = [
  {
    id: 'safe-google',
    label: 'Sample: https://www.google.com',
    tag: 'Sample',
    input: 'https://www.google.com',
    expectedVerdict: 'SAFE',
    expectedRuleIds: [],
    expectedPoints: 0,
    note: 'Safe baseline domain',
  },
  {
    id: 'safe-cloudflare',
    label: 'Sample: cloudflare.com',
    tag: 'Sample',
    input: 'cloudflare.com',
    expectedVerdict: 'SAFE',
    expectedRuleIds: [],
    expectedPoints: 0,
    note: 'Safe baseline domain',
  },
  {
    id: 'safe-wikipedia',
    label: 'Sample: wikipedia.org',
    tag: 'Sample',
    input: 'wikipedia.org',
    expectedVerdict: 'SAFE',
    expectedRuleIds: [],
    expectedPoints: 0,
    note: 'Safe baseline domain',
  },
  {
    id: 'safe-jazzcash',
    label: 'Sample: jazzcash.com.pk',
    tag: 'Sample',
    input: 'jazzcash.com.pk',
    expectedVerdict: 'SAFE',
    expectedRuleIds: [],
    expectedPoints: 0,
    note: 'Official brand domain',
  },
  {
    id: 'safe-jazzcash-app',
    label: 'Sample: https://app.jazzcash.com.pk/login',
    tag: 'Sample',
    input: 'https://app.jazzcash.com.pk/login',
    expectedVerdict: 'SAFE',
    expectedRuleIds: [],
    expectedPoints: 0,
    note: 'Official subdomain is official',
  },
  {
    id: 'safe-nadra',
    label: 'Sample: nadra.gov.pk',
    tag: 'Sample',
    input: 'nadra.gov.pk',
    expectedVerdict: 'SAFE',
    expectedRuleIds: [],
    expectedPoints: 0,
    note: 'Official .gov.pk domain',
  },
  {
    id: 'trap-sim-cnic',
    label: 'Sample: SIM block + CNIC verify with fake JazzCash domain',
    tag: 'Sample',
    input:
      'Aap ka SIM block ho jayega. Abhi CNIC verify karein: http://jazzcash-verify-now.example/login',
    expectedVerdict: 'DANGEROUS',
    expectedRuleIds: ['PK-001', 'PK-002', 'DNS-001', 'COR-001'],
    expectedPoints: 80,
    note: 'PK-001 + PK-002 + live NXDOMAIN on the reserved .example host',
  },
  {
    id: 'trap-bisp-shortener',
    label: 'Sample: BISP inam + bit.ly shortener',
    tag: 'Sample',
    input:
      'Mubarak ho! Aap ne BISP inam jeeta hai. Link par click karein http://bit.ly/abc123 aur CNIC likhein',
    expectedVerdict: 'DANGEROUS',
    expectedRuleIds: ['PK-002', 'PK-003', 'PK-004', 'COR-001'],
    expectedPoints: 75,
    note: 'PK-002 + PK-003 + PK-004 (inam prize lure); bit.ly resolves in the mock baseline',
  },
  {
    id: 'otp-request-only',
    label: 'Sample: Apna OTP bata dein',
    tag: 'Sample',
    input: 'Apna OTP bata dein',
    expectedVerdict: 'SUSPICIOUS',
    expectedRuleIds: ['PK-002'],
    expectedPoints: 25,
    note: 'OTP request alone is +25, SUSPICIOUS',
  },
  {
    id: 'safe-chai',
    label: 'Sample: Kal milte hain, chai pe',
    tag: 'Sample',
    input: 'Kal milte hain, chai pe',
    expectedVerdict: 'SAFE',
    expectedRuleIds: [],
    expectedPoints: 0,
    note: 'Friendly message with no red flags',
  },
  {
    id: 'punycode-jazzcsh',
    label: 'Sample: punycode lookalike domain',
    tag: 'Sample',
    input: 'http://xn--jazzcsh-q9a.example',
    expectedVerdict: 'DANGEROUS',
    expectedRuleIds: ['PK-001', 'DOM-001', 'DNS-001', 'COR-001'],
    expectedPoints: 65,
    note: 'DOM-001 punycode; decoded label also resembles jazzcash',
  },
  {
    id: 'url-credentials-raw-ip',
    label: 'Sample: credentials on a raw IP URL',
    tag: 'Sample',
    input: 'http://user:pass@192.0.2.10/login',
    expectedVerdict: 'SUSPICIOUS',
    expectedRuleIds: ['URL-001'],
    expectedPoints: 30,
    note: 'Two URL-001 conditions: credentials (+15) and raw-IP host (+15)',
  },
  {
    id: 'safe-jazzy',
    label: 'Sample: jazzy.com (short-brand exact-match rule)',
    tag: 'Sample',
    input: 'jazzy.com',
    expectedVerdict: 'SAFE',
    expectedRuleIds: [],
    expectedPoints: 0,
    note: 'Short brand jazz requires an exact token; jazzy is not flagged',
  },
  {
    id: 'safe-mcbride',
    label: 'Sample: mcbride.com (short-brand exact-match rule)',
    tag: 'Sample',
    input: 'mcbride.com',
    expectedVerdict: 'SAFE',
    expectedRuleIds: [],
    expectedPoints: 0,
    note: 'Short brand mcb requires an exact token; mcbride is not flagged',
  },
  {
    id: 'trap-subdomain-trick',
    label: 'Sample: jazzcash.com.pk.evil-site.example subdomain trick',
    tag: 'Sample',
    input: 'jazzcash.com.pk.evil-site.example',
    expectedVerdict: 'DANGEROUS',
    expectedRuleIds: ['PK-001', 'DNS-001', 'COR-001'],
    expectedPoints: 50,
    note: 'Registrable domain is evil-site.example, not the official jazzcash.com.pk',
  },
  {
    id: 'safe-legit-message',
    label: 'Sample: message linking to official JazzCash',
    tag: 'Sample',
    input: 'Ye JazzCash ki official website hai: https://www.jazzcash.com.pk/',
    expectedVerdict: 'SAFE',
    expectedRuleIds: [],
    expectedPoints: 0,
    note: 'Message with a legitimate official link',
  },
  {
    id: 'free-spell-prize-claim',
    label: 'Sample: free-spelled Roman Urdu prize claim (PK-005)',
    tag: 'Sample',
    input: 'mubarak hoa ap ki lottery nikal ai hai 5000000 rs ki abhi claim kr',
    expectedVerdict: 'SUSPICIOUS',
    expectedRuleIds: ['PK-005'],
    expectedPoints: 25,
    note: 'Normalization + PK-005 alone: claim, amount and call-to-action without a link',
  },
  {
    id: 'free-spell-prize-link',
    label: 'Sample: free-spelled prize claim with bare link word',
    tag: 'Sample',
    input: 'mubarak hoa ap ki lottery nikal ai hai 5000000 rs ki abhi claim karoa iss link pr',
    expectedVerdict: 'DANGEROUS',
    expectedRuleIds: ['PK-002', 'PK-005', 'COR-001'],
    expectedPoints: 65,
    note: 'Bare link word counts as a link request for PK-002; combined with PK-005 reaches DANGEROUS',
  },
  {
    id: 'prize-claim-with-link',
    label: 'Sample: prize claim with a real URL',
    tag: 'Sample',
    input: 'Mubarak ho aap ne 1 lakh jeeta hai, abhi claim karein: http://prize-claim.example/win',
    expectedVerdict: 'DANGEROUS',
    expectedRuleIds: ['PK-002', 'PK-005', 'DNS-001', 'COR-001'],
    expectedPoints: 75,
    note: 'PK-002 + PK-005 + live NXDOMAIN + COR-001 with a real URL',
  },
];
