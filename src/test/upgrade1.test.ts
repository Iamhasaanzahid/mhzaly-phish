import { describe, expect, it } from 'vitest';
import { analyzeInput } from '../lib/analyze';
import { detectLureLanguage, detectSensitiveRequests, LURE_TERMS } from '../lib/detect';
import { normalizeUrduForMatch } from '../lib/text';
import { mockOptions, nxdomainDns } from './helpers';

const pk002 = (findings: { ruleId: string; points: number; evidence: string }[]) =>
  findings.find((finding) => finding.ruleId === 'PK-002');

describe('Upgrade 1: Urdu-script lure detection (PK-002)', () => {
  it('stores every required Urdu phrase in the documented LURE_TERMS array', () => {
    const required = [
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
    ];
    for (const term of required) expect(LURE_TERMS).toContain(term);
  });

  it('normalises diacritics, tatweel, letter variants and Arabic-Indic/Eastern digits', () => {
    expect(normalizeUrduForMatch('اَکاؤنــٹ بَند')).toBe('اکاؤنٹ بند');
    expect(normalizeUrduForMatch('ك ی ھ ة')).toBe('ک ی ہ ہ');
    expect(normalizeUrduForMatch('۰۱۲۳۴۵۶۷۸۹ ٠١٢٣٤٥٦٧٨٩')).toBe('0123456789 0123456789');
  });

  it('scam 1: account blocked + CNIC verify in Urdu script is SUSPICIOUS or DANGEROUS', async () => {
    const result = await analyzeInput(
      'آپ کا اکاؤنٹ بند ہو جائے گا۔ فوری شناختی کارڈ کی تصدیق کریں۔',
      mockOptions(),
    );
    expect(['SUSPICIOUS', 'DANGEROUS']).toContain(result.verdict);
    const finding = pk002(result.findings);
    expect(finding?.points).toBe(30);
    expect(finding?.evidence).toContain('فوری');
    expect(finding?.evidence).toContain('شناختی کارڈ');
  });

  it('scam 2: SIM block + OTP request with link in Urdu script is SUSPICIOUS or DANGEROUS', async () => {
    const result = await analyzeInput(
      'سم بند ہو جائے گا! ابھی او ٹی پی بھیجیں: http://snap-verify.example/login',
      mockOptions(),
    );
    expect(['SUSPICIOUS', 'DANGEROUS']).toContain(result.verdict);
    const finding = pk002(result.findings);
    expect(finding?.points).toBe(30);
    expect(finding?.evidence).toContain('سم بند');
    expect(finding?.evidence).toContain('او ٹی پی');
  });

  it('scam 3: suspended + verify + CNIC with lookalike link in Urdu script is DANGEROUS', async () => {
    const result = await analyzeInput(
      'معطل ہو جائے گا! فوری ویریفائی کریں اور سی این آئی سی بھیجیں: http://jazzcash-verify-now.example/login',
      mockOptions({
        dns: { 'jazzcash-verify-now.example': nxdomainDns('jazzcash-verify-now.example') },
      }),
    );
    expect(result.verdict).toBe('DANGEROUS');
    const finding = pk002(result.findings);
    expect(finding?.points).toBe(30);
    expect(finding?.evidence).toContain('فوری');
    expect(finding?.evidence).toMatch(/سی این آئی سی/);
  });

  it('harmless 1: greeting in Urdu script stays SAFE', async () => {
    const result = await analyzeInput('السلام علیکم، آپ کیسے ہیں؟', mockOptions());
    expect(result.verdict).toBe('SAFE');
    expect(result.score).toBe(0);
  });

  it('harmless 2: ordinary Urdu message with ابھی but no link/request stays SAFE', async () => {
    const result = await analyzeInput('میں ابھی گھر پہنچ رہا ہوں، پھر بات کرتے ہیں۔', mockOptions());
    expect(result.verdict).toBe('SAFE');
    expect(result.score).toBe(0);
  });

  it('harmless 3: ordinary Urdu message about a meeting stays SAFE', async () => {
    const result = await analyzeInput('براہ کرم کل کی میٹنگ کا وقت بتائیں۔', mockOptions());
    expect(result.verdict).toBe('SAFE');
    expect(result.score).toBe(0);
  });

  it('matches Urdu variants after normalisation and quotes the original phrase as evidence', async () => {
    const text = 'اَکاؤنــٹ بَند! فَوری تَصْدِیق کریں: http://jazzcash-verify-now.example/login';
    const lures = detectLureLanguage(text);
    expect(lures.map((lure) => lure.term)).toContain('اکاؤنٹ بند');
    expect(lures.map((lure) => lure.term)).toContain('فوری');
    const result = await analyzeInput(text, mockOptions());
    const finding = pk002(result.findings);
    expect(finding?.points).toBe(30);
    expect(finding?.evidence).toContain('اَکاؤنــٹ بَند');
  });

  it('scores a standalone Urdu OTP/PIN request at +25 with the matched phrase in evidence', async () => {
    for (const text of ['اپنا او ٹی پی بھیجیں', 'اپنا پن کوڈ بتائیں']) {
      const result = await analyzeInput(text, mockOptions());
      const finding = pk002(result.findings);
      expect(finding?.points).toBe(25);
      expect(finding?.evidence).toMatch(/او ٹی پی|پن کوڈ/);
      expect(result.verdict).toBe('SUSPICIOUS');
    }
  });

  it('still excludes negated Urdu requests', () => {
    expect(detectSensitiveRequests('OTP کسی کے ساتھ شیئر نہ کریں')).toEqual([]);
    expect(detectSensitiveRequests('کبھی اپنا پن کوڈ کسی کو نہ بتائیں')).toEqual([]);
  });
});
