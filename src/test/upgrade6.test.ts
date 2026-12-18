import { describe, expect, it } from 'vitest';
import { analyzeInput } from '../lib/analyze';
import { detectLureLanguage } from '../lib/detect';
import {
  collapseRepeatedLetters,
  normalizeRomanForMatch,
  ROMAN_URDU_VARIANT_MAP,
} from '../lib/text';
import { mockOptions } from './helpers';

const scoringRuleIds = (findings: { ruleId: string; points: number }[]) =>
  Array.from(
    new Set(findings.filter((finding) => finding.points > 0).map((finding) => finding.ruleId)),
  );

const findingById = (
  findings: { ruleId: string; points: number; evidence: string; title?: string }[],
  ruleId: string,
) => findings.find((finding) => finding.ruleId === ruleId);

describe('Upgrade 6 (Step A): free-spelled Roman Urdu normalization and PK-005', () => {
  it('documents every required variant mapping', () => {
    const required: [string, string][] = [
      ['hai', 'hai'],
      ['hy', 'hai'],
      ['ha', 'hai'],
      ['ae', 'hai'],
      ['ai', 'hai'],
      ['hoa', 'hua'],
      ['hua', 'hua'],
      ['hoya', 'hua'],
      ['kr', 'kar'],
      ['kro', 'kar'],
      ['karo', 'kar'],
      ['karoa', 'kar'],
      ['karen', 'kar'],
      ['karein', 'kar'],
      ['krein', 'kar'],
      ['kren', 'kar'],
      ['pr', 'par'],
      ['par', 'par'],
      ['per', 'par'],
      ['mubarak', 'mubarak'],
      ['mubarik', 'mubarak'],
      ['mbarak', 'mubarak'],
      ['lottery', 'lottery'],
      ['lotri', 'lottery'],
      ['lotary', 'lottery'],
      ['inam', 'inam'],
      ['inaam', 'inam'],
      ['anam', 'inam'],
      ['nikal', 'nikla'],
      ['nikli', 'nikla'],
      ['nikla', 'nikla'],
      ['mila', 'mila'],
      ['mili', 'mila'],
      ['mil', 'mila'],
      ['jeeta', 'jeeta'],
      ['jita', 'jeeta'],
      ['jeeti', 'jeeta'],
      ['claim', 'claim'],
      ['clam', 'claim'],
      ['claaim', 'claim'],
      ['lakh', 'lakh'],
      ['lac', 'lakh'],
      ['lack', 'lakh'],
      ['crore', 'crore'],
      ['karor', 'crore'],
      ['rs', 'rs'],
      ['rupay', 'rs'],
      ['rupees', 'rs'],
      ['rupaye', 'rs'],
      ['abhi', 'abhi'],
      ['abi', 'abhi'],
      ['abhee', 'abhi'],
    ];
    for (const [variant, canonical] of required) {
      expect(ROMAN_URDU_VARIANT_MAP[variant]).toBe(canonical);
    }
  });

  it('lowercases, strips punctuation, collapses 3+ repeats and applies the variant map', () => {
    expect(collapseRepeatedLetters('claaaim')).toBe('claaim');
    expect(normalizeRomanForMatch('MUBARIK, Hoa! kRO... CLAAAIM')).toBe(
      'mubarak hua kar claim',
    );
    expect(normalizeRomanForMatch('lotri 5000000 RS pr abhi')).toBe(
      'lottery 5000000 rs par abhi',
    );
  });

  it('matches lure keywords of 6+ letters with edit distance <= 1 and keeps raw evidence', () => {
    const fuzzy = detectLureLanguage('Mera acount blocked hai');
    expect(fuzzy.map((lure) => lure.term)).toContain('account blocked');
    expect(fuzzy.find((lure) => lure.term === 'account blocked')?.raw).toBe('acount blocked');

    const repeated = detectLureLanguage('Mera acoount blockeed hai');
    expect(repeated.map((lure) => lure.term)).toContain('account blocked');

    // Short keywords under 6 letters require exact matches, not fuzzy edits.
    expect(detectLureLanguage('abhe').map((lure) => lure.term)).not.toContain('abhi');
  });

  it('flags the three formerly SAFE free-spelled messages as at least SUSPICIOUS', async () => {
    const messages = [
      'mubarak hoa ap ki lottery nikal ai hai 5000000 rs ki abhi claim kr',
      'Mubarak hol Aap koa 1 lakh mila hai abhi link par click karoa',
      'mubarak hoa ap ki lottery nikal ai hai 5000000 rs ki abhi claim karoa iss link pr',
    ];
    for (const message of messages) {
      const result = await analyzeInput(message, mockOptions());
      expect(['SUSPICIOUS', 'DANGEROUS']).toContain(result.verdict);
      expect(result.score).toBeGreaterThanOrEqual(25);
      expect(scoringRuleIds(result.findings)).toContain('PK-005');
    }
  });

  it('flags the three required prize/money claim examples as at least SUSPICIOUS', async () => {
    const messages = [
      'Mubarak ho aap ne 1 lakh jeeta hai, abhi claim karein',
      'inam nikla hai 10 lakh ka, link par click kro',
      'BISP se 25000 rs mile hain abhi verify kro',
    ];
    for (const message of messages) {
      const result = await analyzeInput(message, mockOptions());
      expect(['SUSPICIOUS', 'DANGEROUS']).toContain(result.verdict);
      expect(result.score).toBeGreaterThanOrEqual(25);
      const pk005 = findingById(result.findings, 'PK-005');
      expect(pk005?.points).toBe(25);
      expect(pk005?.title).toBe('Prize or money claim without a link');
    }
  });

  it('PK-005 evidence lists exact original matched words and amount', async () => {
    const result = await analyzeInput(
      'mubarak hoa ap ki lottery nikal ai hai 5000000 rs ki abhi claim kr',
      mockOptions(),
    );
    const pk005 = findingById(result.findings, 'PK-005');
    expect(pk005?.evidence).toContain('"mubarak"');
    expect(pk005?.evidence).toContain('"lottery"');
    expect(pk005?.evidence).toContain('"nikal"');
    expect(pk005?.evidence).toContain('"5000000"');
    expect(pk005?.evidence).toContain('"rs"');
    expect(pk005?.evidence).toContain('"abhi"');
    expect(pk005?.evidence).toContain('"claim"');
  });

  it('keeps the five harmless messages SAFE with score 0', async () => {
    const harmless = [
      'Mubarak ho! Kal shadi ki dawat hai, aana zaroor',
      'Lottery ka result akhbar mein aaya, dekha?',
      'Bhai 1 lakh udhaar chahiye, kal dunga',
      'Aaj chai pe milte hain',
      'Mubarak ho, aap ki job lag gayi, party kab hai?',
    ];
    for (const message of harmless) {
      const result = await analyzeInput(message, mockOptions());
      expect(result.verdict).toBe('SAFE');
      expect(result.score).toBe(0);
      expect(scoringRuleIds(result.findings)).toEqual([]);
    }
  });

  it('PK-005 alone caps the verdict at SUSPICIOUS and does not fire PK-002 without a link/request', async () => {
    const result = await analyzeInput(
      'Mubarak ho aap ne 1 lakh jeeta hai, abhi claim karein',
      mockOptions(),
    );
    expect(result.verdict).toBe('SUSPICIOUS');
    expect(result.rawScore).toBe(25);
    expect(result.score).toBe(25);
    expect(scoringRuleIds(result.findings)).toEqual(['PK-005']);
    expect(findingById(result.findings, 'PK-002')).toBeUndefined();
  });

  it('treats the bare words link/lnk without a URL as a link request for PK-002', async () => {
    for (const word of ['link', 'lnk']) {
      const result = await analyzeInput(
        `Account band hai, abhi ${word} par click karein`,
        mockOptions(),
      );
      const pk002 = findingById(result.findings, 'PK-002');
      expect(pk002?.points).toBe(30);
      expect(pk002?.evidence).toContain(`link request: "${word}"`);
      expect(result.indicators.some((indicator) => indicator.type === 'url')).toBe(false);
      expect(result.verdict).toBe('SUSPICIOUS');
    }
  });

  it('reaches DANGEROUS with PK-002 + PK-005 + COR-001 when a real URL or sensitive request exists', async () => {
    const messages = [
      'Mubarak ho aap ne 1 lakh jeeta hai, abhi claim karein: http://prize-claim.example/win',
      'Mubarak ho aap ne 1 lakh jeeta hai, abhi claim karein aur CNIC bhejein',
      'Mubarak ho aap ne 1 lakh jeeta hai, abhi claim karein aur OTP bhejein',
      'Mubarak ho aap ne 1 lakh jeeta hai, abhi claim karein aur PIN bhejein',
      'Mubarak ho aap ne 1 lakh jeeta hai, abhi claim karein aur bank card number bhejein',
    ];
    for (const message of messages) {
      const result = await analyzeInput(message, mockOptions());
      expect(result.verdict).toBe('DANGEROUS');
      expect(scoringRuleIds(result.findings)).toEqual(['PK-002', 'PK-005', 'COR-001']);
      expect(result.score).toBe(65);
    }
  });

  it('adds the zero-point honest hint for a no-link, no-rule MESSAGE', async () => {
    const romanHint =
      'Koi link nahi mila. Agar message paisay, OTP ya CNIC maangta hai to phir bhi ehtiyat karein.';
    const englishHint =
      'No link was found. If the message asks for money, OTP or CNIC, still be careful.';
    const result = await analyzeInput('Aaj ghar jaldi ja raha hoon', mockOptions());
    expect(result.inputKind).toBe('MESSAGE');
    expect(result.verdict).toBe('SAFE');
    expect(result.score).toBe(0);
    expect(result.safeHint?.roman).toBe(romanHint);
    expect(result.safeHint?.en).toBe(englishHint);
    const safe002 = findingById(result.findings, 'SAFE-002');
    expect(safe002?.points).toBe(0);
    expect(safe002?.evidence).toContain(romanHint);
    expect(safe002?.evidence).toContain(englishHint);
    // The hint never adds points: no finding with points > 0 exists.
    expect(result.findings.every((finding) => finding.points === 0)).toBe(true);
  });

  it('does not add the hint for URLs/domains, scoring messages, or other input kinds', async () => {
    const url = await analyzeInput('https://www.google.com', mockOptions());
    expect(url.safeHint).toBeUndefined();
    const scored = await analyzeInput('Apna OTP bata dein', mockOptions());
    expect(scored.safeHint).toBeUndefined();
    const domain = await analyzeInput('google.com', mockOptions());
    expect(domain.safeHint).toBeUndefined();
  });
});
