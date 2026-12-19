import { describe, expect, it, vi } from 'vitest';
import { analyzeInput } from '../lib/analyze';
import {
  mockOptions,
  noMailAuthDns,
  nxdomainDns,
  resolvedDns,
  unavailableDns,
} from './helpers';

const BASELINES = ['google.com', 'cloudflare.com', 'wikipedia.org', 'jazzcash.com.pk', 'nadra.gov.pk'];

describe('benign baselines', () => {
  it.each(BASELINES)('%s is SAFE', async (domain) => {
    const result = await analyzeInput(domain, mockOptions());
    expect(result.verdict).toBe('SAFE');
    expect(result.score).toBeLessThanOrEqual(24);
    expect(result.findings.map((f) => f.ruleId)).not.toContain('PK-001');
    expect(result.findings.map((f) => f.ruleId)).not.toContain('COR-001');
    expect(result.findings.map((f) => f.ruleId)).not.toContain('DNS-001');
  });

  it('a normal friendly message is SAFE', async () => {
    const result = await analyzeInput(
      'Assalam o Alaikum! Kal milte hain, sab theek? Apna OTP kisi ke sath share na karein.',
      mockOptions(),
    );
    expect(result.verdict).toBe('SAFE');
    expect(result.score).toBe(0);
    expect(result.inputKind).toBe('MESSAGE');
  });

  it('a safe official link is SAFE', async () => {
    const result = await analyzeInput('https://www.jazzcash.com.pk/', mockOptions());
    expect(result.verdict).toBe('SAFE');
    expect(result.findings.map((f) => f.ruleId)).not.toContain('PK-001');
    expect(result.dns[0]?.a.status).toBe('ok');
  });
});

describe('samples and verdict quality', () => {
  it('fake JazzCash-style link is DANGEROUS', async () => {
    const result = await analyzeInput(
      'http://jazzcash-secure-verify.xyz/login',
      mockOptions({ dns: { 'jazzcash-secure-verify.xyz': nxdomainDns('jazzcash-secure-verify.xyz') } }),
    );
    expect(result.verdict).toBe('DANGEROUS');
    expect(result.score).toBeGreaterThanOrEqual(50);
    expect(result.findings.map((f) => f.ruleId)).toContain('PK-001');
    expect(result.findings.find((f) => f.ruleId === 'PK-001')?.evidence).toContain(
      'jazzcash-secure-verify.xyz',
    );
  });

  it('Roman Urdu CNIC/SIM lure SMS is DANGEROUS', async () => {
    const result = await analyzeInput(
      'Mubarak ho! Aap ka SIM block hone wala hai. Turant CNIC verify karein aur OTP bhejein: http://easypaisa-verify.xyz/sim-block',
      mockOptions({ dns: { 'easypaisa-verify.xyz': nxdomainDns('easypaisa-verify.xyz') } }),
    );
    expect(result.verdict).toBe('DANGEROUS');
    expect(result.reasons.length).toBeGreaterThanOrEqual(2);
    expect(result.reasons.length).toBeLessThanOrEqual(3);
  });

  it('returns 2-3 reasons and every reason traces to a finding', async () => {
    const cases = [
      'google.com',
      'Assalam o Alaikum, kal milte hain.',
      'Please share your OTP with me',
      'http://jazzcash-secure-verify.xyz/login',
      'http://jazzcash-secure-verify.xyz/login?account-band=true',
    ];
    for (const input of cases) {
      const result = await analyzeInput(input, mockOptions());
      expect(result.reasons.length).toBeGreaterThanOrEqual(2);
      expect(result.reasons.length).toBeLessThanOrEqual(3);
      const ids = new Set(result.findings.map((finding) => finding.id));
      for (const reason of result.reasons) {
        expect(ids.has(reason.findingId)).toBe(true);
        expect(reason.text.roman.length).toBeGreaterThan(0);
        expect(reason.text.en.length).toBeGreaterThan(0);
        expect(reason.text.ur.length).toBeGreaterThan(0);
      }
    }
  });

  it('every finding carries a ruleId, points, exact evidence and valid provenance', async () => {
    const result = await analyzeInput(
      'Mubarak ho! Turant CNIC verify karein aur OTP bhejein: https://jazzcash-verify.xyz/login',
      mockOptions({ dns: { 'jazzcash-verify.xyz': noMailAuthDns('jazzcash-verify.xyz') } }),
    );
    expect(result.findings.length).toBeGreaterThan(0);
    for (const finding of result.findings) {
      expect(finding.ruleId).toMatch(/^(?:PK|DOM|URL|DNS|COR|SAFE)-\d{3}$/);
      expect(Number.isInteger(finding.points)).toBe(true);
      expect(finding.evidence.length).toBeGreaterThan(0);
      expect(['LIVE SIGNAL', 'RULE MATCH', 'SIMULATED']).toContain(finding.provenance);
      expect(['LIVE SIGNAL', 'RULE MATCH']).toContain(finding.origin);
    }
  });

  it('marks simulated demo runs and every finding as SIMULATED', async () => {
    const result = await analyzeInput(
      'Mubarak ho! Turant CNIC verify karein: http://jazzcash-verify.xyz/login',
      mockOptions({ simulated: true }),
    );
    expect(result.simulated).toBe(true);
    expect(result.provenance).toBe('SIMULATED');
    expect(result.findings.length).toBeGreaterThan(0);
    for (const finding of result.findings) {
      expect(finding.provenance).toBe('SIMULATED');
    }
  });

  it('caps very long input and reports truncation', async () => {
    const result = await analyzeInput(`${'salam '.repeat(3000)} https://example.com`, mockOptions());
    expect(result.truncated).toBe(true);
    expect(result.inputBytes).toBeLessThanOrEqual(8192);
    expect(result.text.length).toBeLessThanOrEqual(8192);
  });
});

describe('live-check degradation', () => {
  it('shows check unavailable and never guesses when DNS fails', async () => {
    const result = await analyzeInput(
      'https://jazzcsh.xyz/login',
      mockOptions({ dns: { 'jazzcsh.xyz': unavailableDns('jazzcsh.xyz') } }),
    );
    const ruleIds = result.findings.map((f) => f.ruleId);
    expect(ruleIds).not.toContain('DNS-001');
    expect(ruleIds).not.toContain('DNS-002');
    expect(ruleIds).toContain('DNS-ERR');
    const dnsErr = result.findings.find((f) => f.ruleId === 'DNS-ERR');
    expect(dnsErr?.points).toBe(0);
    expect(dnsErr?.evidence).toContain('No DNS rule was applied');
    expect(result.dns[0]?.a.status).toBe('unavailable');
    expect(result.score).toBeGreaterThanOrEqual(50); // structural rules still stand on their own
  });

  it('does not fire DOM-005 when the mocked RDAP response is unavailable', async () => {
    const result = await analyzeInput(
      'https://fresh-example.com/',
      mockOptions({ lookupRdap: async (domain) => ({ domain, status: 'unavailable', error: 'RDAP timeout' }) }),
    );
    expect(result.findings.map((f) => f.ruleId)).not.toContain('DOM-005');
    expect(result.rdap[0]?.status).toBe('unavailable');
  });

  it('looks up at most 3 domains and marks the rest skipped', async () => {
    const lookupDomain = vi.fn(async (domain: string) => resolvedDns(domain));
    const lookupRdap = vi.fn(async (domain: string) => ({ domain, status: 'not_available' as const }));
    const result = await analyzeInput(
      'a.example.com b.example.com c.example.com d.example.com',
      mockOptions({ lookupDomain, lookupRdap }),
    );
    expect(lookupDomain).toHaveBeenCalledTimes(3);
    expect(lookupRdap).toHaveBeenCalledTimes(3);
    expect(result.dns).toHaveLength(4);
    expect(result.dns[3]?.a.status).toBe('skipped');
    expect(result.dns[3]?.a.error).toContain('limit');
    expect(result.rdap[3]?.status).toBe('skipped');
  });
});

describe('approved scam-gap coverage (OTP/PIN/CVV/password, groups, Faysal Bank)', () => {
  it.each([
    'apna OTP share karein',
    'OTP code bhejein',
    'OTP bata dein',
    'pin batayein',
    'CVV share karein',
    'password send karein',
    'اپنا او ٹی پی شیئر کریں',
    'اپنا پن کوڈ بتائیں',
  ])('treats an imperative sensitive request as PK-002: %s', async (text) => {
    const result = await analyzeInput(text, mockOptions());
    const pk002 = result.findings.find((finding) => finding.ruleId === 'PK-002');
    expect(pk002).toBeTruthy();
    expect(pk002?.points).toBe(25);
    expect(result.verdict).toBe('SUSPICIOUS');
  });

  it.each([
    'OTP kisi ko share na karein',
    'kabhi apna PIN share na karein',
    'never share your OTP with anyone',
    'OTP kisi ko na batayein',
    'Aap ka OTP 482913 hai, kisi ko na batayein.',
    'Kisi ko apna password na dein',
    'CVV share mat karein',
    'OTP aur PIN kisi ko na batayein',
  ])('keeps negated sensitive requests SAFE: %s', async (text) => {
    const result = await analyzeInput(text, mockOptions());
    expect(result.verdict).toBe('SAFE');
    expect(result.score).toBe(0);
    expect(result.findings.some((finding) => finding.ruleId === 'PK-002')).toBe(false);
  });

  it('flags a task-group earning invite with a link as at least SUSPICIOUS', async () => {
    const result = await analyzeInput(
      'WhatsApp group join karein aur tasks karke Rs 5000 kamayein: http://task-group.xyz/join',
      mockOptions(),
    );
    expect(result.findings.some((finding) => finding.ruleId === 'PK-004')).toBe(true);
    expect(['SUSPICIOUS', 'DANGEROUS']).toContain(result.verdict);
  });

  it('keeps an ordinary group chat SAFE', async () => {
    const result = await analyzeInput('bhai kal group mein jao, kaam ki baat karni hai', mockOptions());
    expect(result.verdict).toBe('SAFE');
    expect(result.score).toBe(0);
  });

  it('keeps the official Faysal Bank domain SAFE and flags a lookalike', async () => {
    const official = await analyzeInput('faysalbank.com', mockOptions());
    expect(official.verdict).toBe('SAFE');
    expect(official.score).toBe(0);
    const lookalike = await analyzeInput('http://faysalbank-alert.xyz', mockOptions());
    expect(['SUSPICIOUS', 'DANGEROUS']).toContain(lookalike.verdict);
    expect(lookalike.findings.some((finding) => finding.ruleId === 'PK-001')).toBe(true);
  });

  it('flags the earlier faysal-alert message at least SUSPICIOUS', async () => {
    const result = await analyzeInput(
      'Faysal Bank alert: unusual transaction. Login here: http://faysalbank-alert.xyz',
      mockOptions(),
    );
    expect(['SUSPICIOUS', 'DANGEROUS']).toContain(result.verdict);
    expect(result.findings.some((finding) => finding.ruleId === 'PK-001')).toBe(true);
  });
});
