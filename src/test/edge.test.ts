import { describe, expect, it, vi } from 'vitest';
import { analyzeInput } from '../lib/analyze';
import { SHORTENER_DOMAINS } from '../lib/brands';
import { detectBrandLookalike } from '../lib/detect';
import { ADVICE, HEADLINES, SAFE_GUARANTEE } from '../lib/copy';
import {
  MAX_INPUT_BYTES,
  MAX_INPUT_CHARS,
  classifyInput,
  countCharacters,
  getRegistrableDomain,
  isOverCharLimit,
  normalizeText,
  prepareInput,
} from '../lib/text';
import { extractIndicators } from '../lib/extract';
import { mockOptions, nxdomainDns, resolvedDns } from './helpers';

describe('edge cases: input limits and empty values', () => {
  it('empty or whitespace input is SAFE and never throws', async () => {
    for (const raw of ['', '   ', '\n\t  \n']) {
      expect(classifyInput(normalizeText(raw))).toBe('MESSAGE');
      const result = await analyzeInput(raw, mockOptions());
      expect(result.verdict).toBe('SAFE');
      expect(result.score).toBe(0);
      expect(result.reasons.length).toBeGreaterThanOrEqual(2);
      expect(result.reasons.length).toBeLessThanOrEqual(3);
    }
  });

  it('counter accepts 8000 chars and rejects 8001; byte cap stays 8192', () => {
    expect(MAX_INPUT_CHARS).toBe(8000);
    expect(MAX_INPUT_BYTES).toBe(8192);
    expect(countCharacters('a'.repeat(8000))).toBe(8000);
    expect(isOverCharLimit('a'.repeat(8000))).toBe(false);
    expect(isOverCharLimit('a'.repeat(8001))).toBe(true);
    expect(countCharacters('😀'.repeat(10))).toBe(10);
    expect(prepareInput('a'.repeat(8001)).truncated).toBe(false);
    expect(prepareInput('a'.repeat(8193)).truncated).toBe(true);
  });
});

describe('edge cases: unicode, zero-width, mixed languages', () => {
  it('strips zero-width characters but keeps emoji', () => {
    const raw = 'Sa\u200Blam 😀 jo\u200Din \uFEFFdost';
    expect(normalizeText(raw)).toBe('Salam 😀 join dost');
    const result = {
      text: normalizeText(raw),
    };
    expect(countCharacters(result.text)).toBeGreaterThan(5);
  });

  it('handles emoji + zero-width + a URL safely', async () => {
    const result = await analyzeInput(
      'Salam 👋\u200B https://www.google.com\u200D',
      mockOptions(),
    );
    expect(result.text).toContain('👋');
    expect(result.text).not.toContain('\u200B');
    expect(result.verdict).toBe('SAFE');
  });

  it('handles mixed Urdu script and English text', async () => {
    const raw =
      'Fake link: http://jazzcash-verify-now.example/login — آپ کا اکاؤنٹ بند ہو جائے گا، فوری تصدیق کریں';
    const result = await analyzeInput(raw, mockOptions());
    expect(result.text).toContain('آپ کا اکاؤنٹ');
    expect(result.text).toContain('Fake link');
    expect(result.findings.some((finding) => finding.ruleId === 'PK-001')).toBe(true);
    expect(result.findings.some((finding) => finding.ruleId === 'PK-002')).toBe(true);
    // Every reason still has Roman, English and Urdu versions.
    for (const reason of result.reasons) {
      expect(reason.text.roman.length).toBeGreaterThan(0);
      expect(reason.text.en.length).toBeGreaterThan(0);
      expect(reason.text.ur.length).toBeGreaterThan(0);
    }
  });
});

describe('edge cases: URLs, hosts and extraction', () => {
  it('checks only the first 3 domains live and marks the rest skipped', async () => {
    const lookupDomain = vi.fn(async (domain: string) => nxdomainDns(domain));
    const lookupRdap = vi.fn(async (domain: string) => ({
      domain,
      status: 'not_available' as const,
    }));
    const result = await analyzeInput(
      'Links: a.example b.example c.example d.example',
      mockOptions({ lookupDomain, lookupRdap }),
    );
    expect(lookupDomain).toHaveBeenCalledTimes(3);
    expect(lookupRdap).toHaveBeenCalledTimes(3);
    expect(result.dns).toHaveLength(4);
    expect(result.dns[3]?.a.status).toBe('skipped');
    expect(result.dns[3]?.a.error).toContain('first 3 domains');
  });

  it('parses a URL with port, credentials and fragment; flags credentials', async () => {
    const raw = 'http://user:pass@example.com:8080/path?x=1#frag';
    const ex = extractIndicators(raw, classifyInput(raw));
    expect(ex.urls[0]?.url.port).toBe('8080');
    expect(ex.urls[0]?.url.hash).toBe('#frag');
    expect(ex.urls[0]?.raw).toBe(raw);
    const result = await analyzeInput(raw, mockOptions());
    const urlFinding = result.findings.find((finding) => finding.ruleId === 'URL-001');
    expect(urlFinding?.points).toBe(15);
    expect(urlFinding?.evidence).toContain('credentials');
  });

  it('normalises uppercase hostnames while preserving the raw evidence', async () => {
    const raw = 'HTTPS://WWW.JAZZCASH.COM.PK/Login';
    const result = await analyzeInput(raw, mockOptions());
    expect(result.inputKind).toBe('URL');
    expect(result.dns[0]?.domain).toBe('www.jazzcash.com.pk');
    expect(result.findings.map((f) => f.ruleId)).not.toContain('PK-001');
    expect(result.verdict).toBe('SAFE');
    expect(result.text).toContain('WWW.JAZZCASH.COM.PK');
  });

  it('handles IDN (converted to punycode) and explicit punycode hosts', async () => {
    const idn = await analyzeInput('https://پاکستان.example', mockOptions());
    expect(idn.dns[0]?.domain.startsWith('xn--')).toBe(true);
    expect(idn.findings.some((f) => f.ruleId === 'DOM-001')).toBe(true);
    const puny = await analyzeInput('http://xn--jazzcsh-q9a.example', mockOptions());
    expect(puny.findings.some((f) => f.ruleId === 'DOM-001')).toBe(true);
  });

  it('handles IPv4 and IPv6 hosts', async () => {
    const v4 = await analyzeInput('http://192.0.2.10:8080/login', mockOptions());
    expect(v4.inputKind).toBe('URL');
    expect(v4.findings.some((f) => f.ruleId === 'URL-001')).toBe(true);
    expect(v4.dns).toHaveLength(0);

    const v6 = await analyzeInput('http://[2001:db8::1]/login', mockOptions());
    expect(v6.inputKind).toBe('URL');
    expect(v6.findings.some((f) => f.ruleId === 'URL-001')).toBe(true);
    expect(v6.indicators.some((i) => i.type === 'url')).toBe(true);

    const bare = await analyzeInput('2001:db8::1', mockOptions());
    expect(bare.inputKind).toBe('IP');
  });

  it('treats a bare word as a SAFE message and a legitimate link as SAFE', async () => {
    const hello = await analyzeInput('hello', mockOptions());
    expect(hello.inputKind).toBe('MESSAGE');
    expect(hello.verdict).toBe('SAFE');
    expect(hello.score).toBe(0);

    const legit = await analyzeInput(
      'Ye hamari official site hai: https://www.jazzcash.com.pk',
      mockOptions(),
    );
    expect(legit.verdict).toBe('SAFE');
    expect(legit.findings.map((f) => f.ruleId)).not.toContain('PK-001');
  });

  it('handles a pasted multi-line auth log', async () => {
    const log = [
      '2026-12-18T01:22:33Z ERROR auth failed user=ali ip=10.0.0.4',
      'Dec 18 01:22:34 host sshd[123]: Failed password for root',
    ].join('\n');
    const result = await analyzeInput(log, mockOptions());
    expect(result.inputKind).toBe('LOG');
    expect(result.reasons.length).toBeGreaterThanOrEqual(2);
    expect(result.reasons.length).toBeLessThanOrEqual(3);
  });
});

describe('edge cases: accuracy and false-positive guards', () => {
  it('phone numbers are indicators only and add no points', async () => {
    const result = await analyzeInput('Call me on 0300-1234567 or +92 300 1234567', mockOptions());
    expect(result.score).toBe(0);
    expect(result.verdict).toBe('SAFE');
    expect(result.indicators.some((i) => i.type === 'phone')).toBe(true);
  });

  it('short brands require exact tokens; long brands allow edit <= 2 and substring', () => {
    expect(detectBrandLookalike('jazzy.com', 'jazzy.com')).toBeNull();
    expect(detectBrandLookalike('mcbride.com', 'mcbride.com')).toBeNull();
    expect(detectBrandLookalike('jazz.com', 'jazz.com')?.brand).toBe('jazz');
    expect(detectBrandLookalike('hbl.com.pk', 'hbl.com.pk')).toBeNull(); // official
    expect(detectBrandLookalike('hbl-login.com', 'hbl-login.com')?.brand).toBe('hbl');
    expect(detectBrandLookalike('jazzcsh.com', 'jazzcsh.com')?.via).toBe('edit');
    expect(detectBrandLookalike('myjazzcash.com', 'myjazzcash.com')?.via).toBe('substring');
    expect(detectBrandLookalike('jazzcash2verify.com', 'jazzcash2verify.com')?.via).toBe('exact');
    expect(detectBrandLookalike('jazzcash-verify.com', 'jazzcash-verify.com')?.via).toBe('exact');
  });

  it('shortener list is the documented set and wa.me is not a shortener', async () => {
    expect(Array.from(SHORTENER_DOMAINS).sort()).toEqual(
      ['bit.ly', 'cutt.ly', 'goo.gl', 'is.gd', 'rb.gy', 'shorturl.at', 't.co', 'tinyurl.com'].sort(),
    );
    expect(SHORTENER_DOMAINS.has('wa.me' as never)).toBe(false);
    const wa = await analyzeInput(
      'Mubarak ho! Inam jeeta hai, CNIC bhejein: https://wa.me/923001234567',
      mockOptions(),
    );
    expect(wa.findings.some((f) => f.ruleId === 'PK-002')).toBe(true);
    expect(wa.findings.some((f) => f.ruleId === 'PK-003')).toBe(false);
  });

  it('caps the verdict at SUSPICIOUS when no strong finding exists even above 50 points', async () => {
    // Raw-IP URL (+15 URL-001) + high-entropy suspicious-TLD domain
    // (+15 DOM-002, +10 DOM-004, +10 COR-001) = 50, but no PK-001/PK-002/
    // credentials — so the verdict must be capped at SUSPICIOUS.
    const result = await analyzeInput(
      'http://203.0.113.9/x http://a8f3k29sd7q1zx5m.xyz/y',
      mockOptions({ lookupDomain: async (domain) => resolvedDns(domain) }),
    );
    expect(result.score).toBeGreaterThanOrEqual(50);
    expect(result.verdict).toBe('SUSPICIOUS');
  });

  it('NXDOMAIN plus a suspicious TLD is never DANGEROUS by itself', async () => {
    const result = await analyzeInput(
      'http://randomword.xyz',
      mockOptions({ dns: { 'randomword.xyz': nxdomainDns('randomword.xyz') } }),
    );
    expect(result.findings.map((f) => f.ruleId)).toContain('DNS-001');
    expect(result.verdict).toBe('SUSPICIOUS');
  });

  it('DNS-002 only fires on a resolving lookalike, not on NXDOMAIN', async () => {
    const nx = await analyzeInput(
      'https://jazzcsh.xyz/login',
      mockOptions({ dns: { 'jazzcsh.xyz': nxdomainDns('jazzcsh.xyz') } }),
    );
    expect(nx.findings.map((f) => f.ruleId)).not.toContain('DNS-002');
    const resolved = await analyzeInput(
      'https://jazzcsh.xyz/login',
      mockOptions({
        dns: {
          'jazzcsh.xyz': {
            domain: 'jazzcsh.xyz',
            a: { status: 'ok', answers: ['203.0.113.7'], provider: 'google' },
            mx: { status: 'ok', answers: [], provider: 'google' },
            txt: { status: 'ok', answers: [], provider: 'google' },
            dmarc: { status: 'nxdomain', answers: [], provider: 'google' },
          },
        },
      }),
    );
    expect(resolved.findings.find((f) => f.ruleId === 'DNS-002')?.points).toBe(10);
  });

  it('supports extra public-suffix entries (gob.pk, fam.pk, web.pk, biz.pk)', () => {
    expect(getRegistrableDomain('a.b.example.gob.pk')).toBe('example.gob.pk');
    expect(getRegistrableDomain('a.b.example.fam.pk')).toBe('example.fam.pk');
    expect(getRegistrableDomain('a.b.example.web.pk')).toBe('example.web.pk');
    expect(getRegistrableDomain('a.b.example.biz.pk')).toBe('example.biz.pk');
  });

  it('exact required copy is present in copy.ts', () => {
    expect(HEADLINES.SAFE.roman).toBe('Koi bara shak wala nishan nahi mila');
    expect(HEADLINES.SAFE.en).toBe('No major red flags found');
    expect(HEADLINES.SAFE.ur).toBe('کوئی بڑا مشکوک نشان نہیں ملا');
    expect(HEADLINES.SUSPICIOUS.roman).toBe('Shak wali cheez hai, ehtiyat karein');
    expect(HEADLINES.SUSPICIOUS.en).toBe('Suspicious, be careful');
    expect(HEADLINES.DANGEROUS.roman).toBe('Khatarnak hai, click na karein');
    expect(HEADLINES.DANGEROUS.en).toBe('Dangerous, do not click');
    expect(SAFE_GUARANTEE.roman).toBe(
      'Yeh guarantee nahi hai. Phir bhi OTP, PIN ya CNIC kisi ko na dein.',
    );
    for (const verdict of ['SUSPICIOUS', 'DANGEROUS'] as const) {
      expect(ADVICE[verdict].roman).toContain('Link par click na karein.');
      expect(ADVICE[verdict].roman).toContain('OTP, PIN, CNIC ya card number kisi ko na dein.');
      expect(ADVICE[verdict].roman).toContain('FIA NR3C');
    }
  });

  it('required reason templates are used', async () => {
    const trap = await analyzeInput(
      'Aap ka SIM block ho jayega. Abhi CNIC verify karein: http://jazzcash-verify-now.example/login',
      mockOptions({ dns: { 'jazzcash-verify-now.example': nxdomainDns('jazzcash-verify-now.example') } }),
    );
    const byRule = (ruleId: string) => trap.findings.find((f) => f.ruleId === ruleId);
    expect(byRule('PK-001')?.reasons.roman).toContain(
      'Yeh domain jazzcash jaisa lagta hai lekin official nahi hai',
    );
    expect(byRule('PK-002')?.reasons.roman).toBe(
      'Message mein jaldi karwane wali ya CNIC/OTP maangne wali zubaan hai',
    );
    expect(byRule('DNS-001')?.reasons.roman).toBe('Yeh domain internet par maujood nahi');

    const puny = await analyzeInput('http://xn--jazzcsh-q9a.example', mockOptions());
    expect(puny.findings.find((f) => f.ruleId === 'DOM-001')?.reasons.roman).toBe(
      'Domain mein chhupay hue nakli huroof hain (punycode)',
    );

    const dnsFail = await analyzeInput(
      'https://jazzcsh.xyz/login',
      mockOptions({
        lookupDomain: async (domain) => ({
          domain,
          a: { status: 'unavailable', answers: [], error: 'timeout after 4000 ms' },
          mx: { status: 'unavailable', answers: [], error: 'timeout after 4000 ms' },
          txt: { status: 'unavailable', answers: [], error: 'timeout after 4000 ms' },
          dmarc: { status: 'unavailable', answers: [], error: 'timeout after 4000 ms' },
        }),
      }),
    );
    expect(dnsFail.findings.find((f) => f.ruleId === 'DNS-ERR')?.reasons.roman).toBe(
      'DNS check abhi available nahi, baaqi rules chal gaye',
    );
  });
});
