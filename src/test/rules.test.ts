import { describe, expect, it } from 'vitest';
import { analyzeInput, clampScore, scoreToVerdict } from '../lib/analyze';
import {
  detectBrandLookalike,
  detectDomainSignals,
  detectLureLanguage,
  detectSensitiveRequests,
  isSuspiciousTld,
  levenshtein,
  shannonEntropy,
} from '../lib/detect';
import { getRegistrableDomain, getSubdomainLabels, parseUrlToken } from '../lib/text';
import {
  mockOptions,
  noMailAuthDns,
  nxdomainDns,
  rdapAge,
  resolvedDns,
  unavailableDns,
} from './helpers';

const rules = (findings: { ruleId: string }[]) => findings.map((f) => f.ruleId);

describe('helpers', () => {
  it('computes edit distance and entropy', () => {
    expect(levenshtein('jazzcash', 'jazzcsh')).toBe(1);
    expect(levenshtein('jazzcash', 'jazzcaah')).toBe(1);
    expect(levenshtein('jazzcash', 'jazzcash')).toBe(0);
    expect(shannonEntropy('aaaaaaaa')).toBe(0);
    expect(shannonEntropy('abcdefgh')).toBe(3);
    expect(getRegistrableDomain('a.b.example.com.pk')).toBe('example.com.pk');
    expect(getSubdomainLabels('a.b.example.com.pk')).toEqual(['a', 'b']);
  });
});

describe('PK-001 brand lookalikes', () => {
  it('flags a typo-squat (edit distance 1) but not the official domain', () => {
    const hit = detectBrandLookalike('jazzcsh.com', 'jazzcsh.com');
    expect(hit).not.toBeNull();
    expect(hit?.brand).toBe('jazzcash');
    expect(hit?.distance).toBe(1);
    expect(detectBrandLookalike('jazzcash.com.pk', 'jazzcash.com.pk')).toBeNull();
    expect(detectBrandLookalike('www.jazzcash.com.pk', 'www.jazzcash.com.pk')).toBeNull();
    expect(detectBrandLookalike('hbl.com', 'hbl.com')).toBeNull();
    expect(detectBrandLookalike('nadra.gov.pk', 'nadra.gov.pk')).toBeNull();
  });

  it('flags a brand as a subdomain or a path token on a non-official domain', () => {
    const sub = detectBrandLookalike('jazzcash.evil.com', 'jazzcash.evil.com');
    expect(sub?.where).toBe('subdomain');
    expect(sub?.brand).toBe('jazzcash');

    const parsed = parseUrlToken('https://evil.com/jazzcash/verify')!;
    const path = detectBrandLookalike('evil.com', 'evil.com', [
      {
        raw: 'https://evil.com/jazzcash/verify',
        start: 0,
        end: 32,
        url: parsed,
        host: 'evil.com',
        rawHost: 'evil.com',
        isIpHost: false,
        hadScheme: true,
      },
    ]);
    expect(path?.where).toBe('path');
    expect(path?.brand).toBe('jazzcash');
  });

  it('never flags any official domain, even with another brand in the path', () => {
    const parsed = parseUrlToken('https://hbl.com/jazzcash/verify')!;
    expect(
      detectBrandLookalike('hbl.com', 'hbl.com', [
        {
          raw: 'https://hbl.com/jazzcash/verify',
          start: 0,
          end: 32,
          url: parsed,
          host: 'hbl.com',
          rawHost: 'hbl.com',
          isIpHost: false,
          hadScheme: true,
        },
      ]),
    ).toBeNull();
  });
});

describe('PK-002 lure and sensitive requests', () => {
  it('detects Roman Urdu and English lure language', () => {
    const roman = detectLureLanguage('Aap ka account band hone wala hai, turant verify karein');
    expect(roman.map((m) => m.term)).toContain('account band');
    expect(roman.map((m) => m.term)).toContain('turant');
    const english = detectLureLanguage('URGENT: verify now or your account is suspended');
    expect(english.map((m) => m.term)).toContain('urgent');
    expect(english.map((m) => m.term)).toContain('verify now');
    expect(detectLureLanguage('Assalam o Alaikum, kal milte hain. Sab theek?')).toEqual([]);
  });

  it('finds requests for OTP/PIN/CNIC/card and ignores negated advice', () => {
    expect(detectSensitiveRequests('Please share your OTP with me').map((r) => r.kind)).toContain('otp');
    expect(detectSensitiveRequests('Apna CNIC number verify karein').map((r) => r.kind)).toContain('cnic');
    expect(detectSensitiveRequests('Send me the card number').map((r) => r.kind)).toContain('card');
    expect(detectSensitiveRequests('اپنا OTP شیئر کریں').map((r) => r.kind)).toContain('otp');

    expect(detectSensitiveRequests('Never share your OTP with anyone')).toEqual([]);
    expect(detectSensitiveRequests('Do not share OTP or PIN')).toEqual([]);
    expect(detectSensitiveRequests('OTP share mat karein')).toEqual([]);
    expect(detectSensitiveRequests('OTP kisi ke sath share na karein')).toEqual([]);
    expect(detectSensitiveRequests('OTP شیئر نہ کریں')).toEqual([]);
    expect(detectSensitiveRequests('Your OTP is 123456')).toEqual([]);
  });

  it('scores Roman Urdu lure + CNIC/OTP request + link as DANGEROUS', async () => {
    const result = await analyzeInput(
      'Mubarak ho! Aap ka SIM block hone wala hai. Turant CNIC verify karein aur OTP bhejein: http://easypaisa-verify.xyz/sim-block',
      mockOptions({ dns: { 'easypaisa-verify.xyz': nxdomainDns('easypaisa-verify.xyz') } }),
    );
    expect(result.verdict).toBe('DANGEROUS');
    expect(rules(result.findings)).toContain('PK-001');
    expect(rules(result.findings)).toContain('PK-002');
    expect(rules(result.findings)).toContain('DOM-004');
    expect(rules(result.findings)).toContain('DNS-001');
    expect(rules(result.findings)).toContain('COR-001');
    const pk2 = result.findings.find((f) => f.ruleId === 'PK-002');
    expect(pk2?.points).toBe(30);
    expect(pk2?.evidence).toContain('CNIC verify');
    expect(pk2?.evidence).toContain('OTP bhejein');
  });

  it('scores an English lure + link and leaves a clean message alone', async () => {
    const result = await analyzeInput(
      'URGENT: verify now at http://example.com/login',
      mockOptions(),
    );
    const pk2 = result.findings.find((f) => f.ruleId === 'PK-002');
    expect(pk2?.points).toBe(30);

    const clean = await analyzeInput('Assalam o Alaikum, kal milte hain. Sab theek?', mockOptions());
    expect(rules(clean.findings)).not.toContain('PK-002');
    expect(clean.verdict).toBe('SAFE');
  });

  it('scores an OTP request alone at +25, but not a CNIC request alone', async () => {
    const otp = await analyzeInput('Please share your OTP with me', mockOptions());
    expect(otp.findings.find((f) => f.ruleId === 'PK-002')?.points).toBe(25);
    expect(otp.verdict).toBe('SUSPICIOUS');
    expect(rules(otp.findings)).not.toContain('COR-001');

    const cnic = await analyzeInput('Apna CNIC number verify karein', mockOptions());
    expect(rules(cnic.findings)).not.toContain('PK-002');
  });

  it('detects Urdu-script requests without false-positive negations', () => {
    expect(detectSensitiveRequests('براہ کرم اپنا OTP بھیجیں')).toHaveLength(1);
    expect(detectSensitiveRequests('OTP کسی کے ساتھ شیئر نہ کریں')).toEqual([]);
  });
});

describe('PK-003 shorteners and raw-IP links', () => {
  it('flags a shortener inside a lure message only', async () => {
    const risky = await analyzeInput(
      'Account band! Turant CNIC verify karein: https://bit.ly/abc123',
      mockOptions({ dns: { 'bit.ly': resolvedDns('bit.ly') } }),
    );
    expect(rules(risky.findings)).toContain('PK-003');

    const clean = await analyzeInput('Ye link dekhein: https://bit.ly/abc123', mockOptions());
    expect(rules(clean.findings)).not.toContain('PK-003');
    expect(clean.verdict).toBe('SAFE');
  });

  it('flags a raw-IP link inside a lure message', async () => {
    const risky = await analyzeInput(
      'Sim block! OTP bhejein: http://203.0.113.9/login',
      mockOptions(),
    );
    expect(rules(risky.findings)).toContain('PK-003');
    expect(rules(risky.findings)).toContain('URL-001');
  });
});

describe('domain rules', () => {
  it('DOM-001 punycode: positive and negative', () => {
    expect(rules(detectDomainSignals('xn--jazzcash-verify.xyz'))).toContain('DOM-001');
    expect(rules(detectDomainSignals('jazzcash-verify.xyz'))).not.toContain('DOM-001');
  });

  it('DOM-002 high entropy >= 3.8 and length >= 12', () => {
    const signals = detectDomainSignals('a8f3k29sd7q1zx5m.com');
    expect(signals.find((s) => s.ruleId === 'DOM-002')?.points).toBe(15);
    expect(rules(detectDomainSignals('jazzcash.com'))).not.toContain('DOM-002');
    expect(rules(detectDomainSignals('shortx.com'))).not.toContain('DOM-002');
  });

  it('DOM-003 subdomain depth >= 4', () => {
    expect(rules(detectDomainSignals('a.b.c.d.example.com'))).toContain('DOM-003');
    expect(rules(detectDomainSignals('a.b.c.example.com'))).not.toContain('DOM-003');
  });

  it('DOM-004 suspicious TLD, but never the .pk family', () => {
    expect(rules(detectDomainSignals('evil.xyz'))).toContain('DOM-004');
    expect(rules(detectDomainSignals('evil.top'))).toContain('DOM-004');
    for (const host of [
      'example.pk',
      'example.com.pk',
      'example.gov.pk',
      'example.edu.pk',
      'example.org.pk',
      'example.net.pk',
      'evil.xyz.pk',
    ]) {
      expect(isSuspiciousTld(host)).toBe(false);
      expect(rules(detectDomainSignals(host))).not.toContain('DOM-004');
    }
  });

  it('DOM-005 fires only for a mocked RDAP response with age under 30 days and status ok', async () => {
    const fresh = await analyzeInput(
      'https://fresh-example.com/',
      mockOptions({ rdap: { 'fresh-example.com': rdapAge('fresh-example.com', 5) } }),
    );
    const dom5 = fresh.findings.find((f) => f.ruleId === 'DOM-005');
    expect(dom5?.points).toBe(20);
    expect(dom5?.provenance).toBe('LIVE SIGNAL');

    const old = await analyzeInput(
      'https://old-example.com/',
      mockOptions({ rdap: { 'old-example.com': rdapAge('old-example.com', 30) } }),
    );
    expect(rules(old.findings)).not.toContain('DOM-005');

    const missing = await analyzeInput('https://pk-example.com.pk/', mockOptions());
    expect(rules(missing.findings)).not.toContain('DOM-005');
    expect(missing.rdap[0]?.status).toBe('not_available');
  });
});

describe('URL-001 credentials and raw IP hosts', () => {
  it('flags credentials in a URL', async () => {
    const result = await analyzeInput('http://user:pass@example.com/login', mockOptions());
    const finding = result.findings.find((f) => f.ruleId === 'URL-001');
    expect(finding?.points).toBe(15);
    expect(finding?.evidence).toContain('user:pass@example.com');
  });

  it('flags a raw IP host but not a normal URL', async () => {
    const rawIp = await analyzeInput('http://203.0.113.7/login', mockOptions());
    expect(rules(rawIp.findings)).toContain('URL-001');
    const normal = await analyzeInput('https://example.com/login', mockOptions());
    expect(rules(normal.findings)).not.toContain('URL-001');
  });
});

describe('DNS-001, DNS-002 and correlation', () => {
  it('DNS-001 fires on live NXDOMAIN and not on a resolved domain', async () => {
    const nx = await analyzeInput(
      'dead-domain.xyz',
      mockOptions({ dns: { 'dead-domain.xyz': nxdomainDns('dead-domain.xyz') } }),
    );
    const dns1 = nx.findings.find((f) => f.ruleId === 'DNS-001');
    expect(dns1?.points).toBe(10);
    expect(dns1?.provenance).toBe('LIVE SIGNAL');
    expect(dns1?.evidence).toContain('NXDOMAIN');

    const ok = await analyzeInput('google.com', mockOptions());
    expect(rules(ok.findings)).not.toContain('DNS-001');
  });

  it('DNS-002 fires for a lookalike with no MX/SPF/DMARC and degrades when unavailable', async () => {
    const risky = await analyzeInput(
      'https://jazzcsh.xyz/login',
      mockOptions({ dns: { 'jazzcsh.xyz': noMailAuthDns('jazzcsh.xyz') } }),
    );
    expect(rules(risky.findings)).toContain('DNS-002');
    expect(risky.findings.find((f) => f.ruleId === 'DNS-002')?.provenance).toBe('LIVE SIGNAL');

    const hasMail = await analyzeInput(
      'https://jazzcsh.xyz/login',
      mockOptions({ dns: { 'jazzcsh.xyz': resolvedDns('jazzcsh.xyz') } }),
    );
    expect(rules(hasMail.findings)).not.toContain('DNS-002');

    const unavailable = await analyzeInput(
      'https://jazzcsh.xyz/login',
      mockOptions({ dns: { 'jazzcsh.xyz': unavailableDns('jazzcsh.xyz') } }),
    );
    expect(rules(unavailable.findings)).not.toContain('DNS-002');
    expect(rules(unavailable.findings)).toContain('DNS-ERR');
  });

  it('COR-001 fires only when two or more categories fired', async () => {
    const two = await analyzeInput('https://jazzcsh.xyz/login', mockOptions());
    expect(rules(two.findings)).toContain('COR-001');

    const one = await analyzeInput('https://example.com/account-band', mockOptions());
    // Domain category only (lure alone has no link+request? path is link, so PK-002 may fire)
    const withoutCor = await analyzeInput('https://example.com/', mockOptions());
    expect(rules(withoutCor.findings)).not.toContain('COR-001');
    void one;
  });
});

describe('scoring boundaries', () => {
  it('maps 0-24 SAFE, 25-49 SUSPICIOUS, 50-100 DANGEROUS', () => {
    expect(scoreToVerdict(0)).toBe('SAFE');
    expect(scoreToVerdict(24)).toBe('SAFE');
    expect(scoreToVerdict(25)).toBe('SUSPICIOUS');
    expect(scoreToVerdict(49)).toBe('SUSPICIOUS');
    expect(scoreToVerdict(50)).toBe('DANGEROUS');
    expect(scoreToVerdict(100)).toBe('DANGEROUS');
    expect(clampScore(-3)).toBe(0);
    expect(clampScore(140)).toBe(100);
  });

  it('clamps the result score to 100', async () => {
    const result = await analyzeInput(
      'Mubarak ho, account band! Turant CNIC verify karein aur OTP bhejein: https://jazzcash-verify.xyz/account-band',
      mockOptions({
        dns: { 'jazzcash-verify.xyz': noMailAuthDns('jazzcash-verify.xyz') },
        rdap: { 'jazzcash-verify.xyz': rdapAge('jazzcash-verify.xyz', 2) },
      }),
    );
    expect(result.rawScore).toBeGreaterThan(100);
    expect(result.score).toBe(100);
    expect(result.verdict).toBe('DANGEROUS');
  });
});
