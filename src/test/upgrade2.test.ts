import { describe, expect, it } from 'vitest';
import { analyzeInput } from '../lib/analyze';
import { BRANDS, OFFICIAL_DOMAINS, SCAM_BRAND_TOKENS } from '../lib/brands';
import {
  detectBrandLookalike,
  detectLocalScamPatterns,
  detectPaymentRequests,
  GROUP_INVITE_KEYWORDS,
  PARCEL_BRAND_TOKENS,
  PARCEL_LURE_KEYWORDS,
  PK004_KEYWORDS,
  PRIZE_LOAN_JOB_KEYWORDS,
  UTILITY_BRAND_TOKENS,
  UTILITY_LURE_KEYWORDS,
} from '../lib/detect';
import { mockOptions } from './helpers';

const byRule = (findings: { ruleId: string; points: number; evidence: string }[], ruleId: string) =>
  findings.find((finding) => finding.ruleId === ruleId);

describe('Upgrade 2: PK-004 local scam patterns', () => {
  it('documents every required keyword and brand token in exported arrays', () => {
    for (const keyword of ['parcel', 'delivery failed', 'address update', 'customs fee']) {
      expect(PARCEL_LURE_KEYWORDS).toContain(keyword);
    }
    for (const keyword of ['bill overdue', 'connection cut']) {
      expect(UTILITY_LURE_KEYWORDS).toContain(keyword);
    }
    for (const keyword of ['loan approved', 'ghar baithe kamayen', 'job offer', 'jeeto', 'inam']) {
      expect(PRIZE_LOAN_JOB_KEYWORDS).toContain(keyword);
    }
    for (const keyword of ['join whatsapp group to earn', 'telegram task']) {
      expect(GROUP_INVITE_KEYWORDS).toContain(keyword);
    }
    for (const token of [
      'tcs', 'leopards', 'k-electric', 'lesco', 'sngpl', 'careem', 'foodpanda', 'ptcl', 'nayatel',
    ]) {
      expect(SCAM_BRAND_TOKENS).toContain(token);
      expect(BRANDS.some((brand) => brand.name === token)).toBe(true);
    }
    expect(PK004_KEYWORDS.parcelBrands).toBe(PARCEL_BRAND_TOKENS);
    expect(PK004_KEYWORDS.utilityBrands).toBe(UTILITY_BRAND_TOKENS);
    expect(PARCEL_BRAND_TOKENS).toEqual(
      expect.arrayContaining(['tcs', 'leopards', 'pakistan post', 'dhl']),
    );
  });

  it('adds official domains only where certain and keeps unsure brands token-only', async () => {
    expect(OFFICIAL_DOMAINS.has('tcsexpress.com')).toBe(true);
    expect(OFFICIAL_DOMAINS.has('careem.com')).toBe(true);
    expect(OFFICIAL_DOMAINS.has('foodpanda.pk')).toBe(true);
    expect(OFFICIAL_DOMAINS.has('ptcl.com.pk')).toBe(true);
    for (const name of ['leopards', 'k-electric', 'lesco', 'sngpl', 'nayatel']) {
      const brand = BRANDS.find((item) => item.name === name);
      expect(brand?.officialDomains).toEqual([]);
    }

    for (const domain of ['tcsexpress.com', 'careem.com', 'foodpanda.pk', 'ptcl.com.pk']) {
      expect(detectBrandLookalike(domain, domain)).toBeNull();
      const result = await analyzeInput(domain, mockOptions());
      expect(result.verdict).toBe('SAFE');
      expect(result.score).toBe(0);
    }
    // Unsure brands are token-only: a domain containing them is never flagged alone.
    for (const domain of [
      'leopards.com.pk', 'lesco.com.pk', 'k-electric.com.pk', 'sngpl.com.pk', 'nayatel.com.pk',
      'leopards-verify.xyz', 'nayatel-bill.top',
    ]) {
      expect(detectBrandLookalike(domain, domain)).toBeNull();
      const result = await analyzeInput(domain, mockOptions());
      expect(byRule(result.findings, 'PK-001')).toBeUndefined();
      expect(byRule(result.findings, 'PK-004')).toBeUndefined();
    }
    // Certain brands still participate in PK-001 lookalike detection.
    expect(detectBrandLookalike('carem.com', 'carem.com')?.brand).toBe('careem');
    expect(detectBrandLookalike('tcs-verify.com', 'tcs-verify.com')?.brand).toBe('tcs');
  });

  it('positive (a): parcel/courier lure mentioning TCS with a link', async () => {
    const result = await analyzeInput(
      'TCS parcel delivery failed. Address update karein: http://tcs-parcel-update.xyz/track',
      mockOptions(),
    );
    const pk4 = byRule(result.findings, 'PK-004');
    expect(pk4?.points).toBe(20);
    expect(pk4?.evidence).toMatch(/tcs/i);
    expect(pk4?.evidence).toMatch(/parcel|delivery failed|address update/i);
    expect(['SUSPICIOUS', 'DANGEROUS']).toContain(result.verdict);
  });

  it('positive (a): Leopards parcel with payment request and no link', async () => {
    const result = await analyzeInput(
      'Leopards courier ne parcel rok liya hai. Customs fee 2500 bhejein Easypaisa number 03001234567',
      mockOptions(),
    );
    const pk4 = byRule(result.findings, 'PK-004');
    expect(pk4?.points).toBe(20);
    expect(pk4?.evidence).toMatch(/leopards/i);
    expect(pk4?.evidence).toMatch(/customs fee/i);
    expect(pk4?.evidence).toMatch(/Easypaisa/i);
  });

  it('positive (b): K-Electric bill overdue + connection cut with payment request/link', async () => {
    const result = await analyzeInput(
      'K-Electric bill overdue! Connection cut ho jayega. Payment karein: http://ke-bill-pay.example',
      mockOptions(),
    );
    const pk4 = byRule(result.findings, 'PK-004');
    expect(pk4?.points).toBe(20);
    expect(pk4?.evidence).toMatch(/K-Electric/i);
    expect(pk4?.evidence).toMatch(/bill overdue/i);
    expect(pk4?.evidence).toMatch(/connection cut/i);
  });

  it('positive (b): SNGPL gas bill due + connection cut with a link', async () => {
    const result = await analyzeInput(
      'SNGPL gas bill due. Connection cut warning, bill bhejein: http://sngpl-pay.xyz',
      mockOptions(),
    );
    const pk4 = byRule(result.findings, 'PK-004');
    expect(pk4?.points).toBe(20);
    expect(pk4?.evidence).toMatch(/SNGPL/i);
  });

  it('positive (c): loan/ghar baithe kamayen + link', async () => {
    const result = await analyzeInput(
      'Loan approved! Ghar baithe kamayen, apply now: http://easy-loan.xyz/apply',
      mockOptions(),
    );
    const pk4 = byRule(result.findings, 'PK-004');
    expect(pk4?.points).toBe(20);
    expect(pk4?.evidence).toMatch(/loan approved/i);
    expect(pk4?.evidence).toMatch(/ghar baithe kamayen/i);
  });

  it('positive (c): jeeto/inam job-offer prize lure with a link', async () => {
    for (const text of [
      'Mubarak ho, jeeto aur inam pao: http://prize.xyz/claim',
      'Job offer! Ghar se kaam, apply: http://jobs.xyz',
    ]) {
      const result = await analyzeInput(text, mockOptions());
      expect(byRule(result.findings, 'PK-004')?.points).toBe(20);
    }
  });

  it('positive (d): fake WhatsApp group / Telegram task invite with a link', async () => {
    const result = await analyzeInput(
      'Join WhatsApp group to earn daily. Telegram task available: http://task-earn.example',
      mockOptions(),
    );
    const pk4 = byRule(result.findings, 'PK-004');
    expect(pk4?.points).toBe(20);
    expect(pk4?.evidence).toMatch(/join whatsapp group to earn/i);
    expect(pk4?.evidence).toMatch(/telegram task/i);
  });

  it('fires with only a sensitive request trigger (no link) and with only a payment request', async () => {
    const sensitive = await analyzeInput(
      'TCS courier parcel address update karein, CNIC verify karein',
      mockOptions(),
    );
    expect(byRule(sensitive.findings, 'PK-004')?.evidence).toMatch(/CNIC verify/i);

    const payment = await analyzeInput(
      'Leopards parcel parcel held hai, customs fee bhejein',
      mockOptions(),
    );
    expect(byRule(payment.findings, 'PK-004')?.points).toBe(20);
    expect(byRule(payment.findings, 'PK-004')?.evidence).toMatch(/customs fee bhejein/i);
  });

  it('negative: harmless courier mention without link/request stays SAFE', async () => {
    for (const text of [
      'Mera TCS parcel kal deliver ho jayega, ghar par maujood hona.',
      'DHL parcel kal aa raha hai, address update ki zaroorat nahi.',
      'Leopards courier ne parcel ghar par chhod diya.',
    ]) {
      const result = await analyzeInput(text, mockOptions());
      expect(byRule(result.findings, 'PK-004')).toBeUndefined();
      expect(result.verdict).toBe('SAFE');
      expect(result.score).toBe(0);
    }
  });

  it('negative: lure pattern without link/request and unrelated link stay SAFE', async () => {
    const noTrigger = await analyzeInput(
      'TCS parcel delivery failed, address update zaroori hai',
      mockOptions(),
    );
    expect(noTrigger.findings.some((finding) => finding.ruleId === 'PK-004')).toBe(false);
    expect(noTrigger.verdict).toBe('SAFE');

    const noTriggerPrize = await analyzeInput('Mubarak ho aap ne inam jeeta', mockOptions());
    expect(noTriggerPrize.findings.some((finding) => finding.ruleId === 'PK-004')).toBe(false);
    expect(noTriggerPrize.verdict).toBe('SAFE');

    const unrelated = await analyzeInput('Yeh mera blog hai: https://example.com', mockOptions());
    expect(unrelated.findings.some((finding) => finding.ruleId === 'PK-004')).toBe(false);
    expect(unrelated.verdict).toBe('SAFE');
  });

  it('routine matcher: keywords only match prose, not URLs/domains', () => {
    expect(detectLocalScamPatterns('TCS parcel delivery failed')).toHaveLength(1);
    expect(detectLocalScamPatterns('tcs delivery failed')).toHaveLength(1);
    expect(detectLocalScamPatterns('delivery failed for my order')).toEqual([]);
    expect(detectLocalScamPatterns('hello world')).toEqual([]);
    expect(detectPaymentRequests('customs fee 2500 bhejein')).toEqual(['customs fee 2500 bhejein']);
    expect(detectPaymentRequests('Easypaisa number par bhejein')).toContain('Easypaisa number');
  });
});
