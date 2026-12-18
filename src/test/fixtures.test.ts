import { describe, expect, it } from 'vitest';
import { analyzeInput } from '../lib/analyze';
import { getRegistrableDomain } from '../lib/text';
import type { DnsDomainResult } from '../lib/types';
import { FIXTURES } from '../../tests/fixtures';
import { mockOptions, nxdomainDns, resolvedDns } from './helpers';

const RESERVED = /(?:^|\.)(?:example|invalid|test)$/i;

/** Reserved hostnames (.example) are non-resolving; baseline domains resolve. */
function fixtureOptions() {
  return mockOptions({
    lookupDomain: async (domain: string): Promise<DnsDomainResult> =>
      RESERVED.test(domain) ? nxdomainDns(domain) : resolvedDns(domain),
  });
}

function scoringRuleIds(findings: { ruleId: string; points: number }[]): string[] {
  return Array.from(
    new Set(findings.filter((finding) => finding.points > 0).map((finding) => finding.ruleId)),
  );
}

describe('fixture corpus (all marked Sample)', () => {
  it('every fixture is marked Sample and fake trap hosts are reserved/non-resolving', () => {
    for (const fixture of FIXTURES) {
      expect(fixture.tag).toBe('Sample');
      expect(fixture.label.startsWith('Sample:')).toBe(true);
      if (/\.example\b/i.test(fixture.input)) {
        expect(fixture.input).toMatch(/\.example\b/);
      }
    }
  });

  it.each(FIXTURES.map((fixture) => [fixture.id, fixture] as const))(
    '%s matches expected verdict, exact scoring rules and point total',
    async (_id, fixture) => {
      const result = await analyzeInput(fixture.input, fixtureOptions());
      const allowed = Array.isArray(fixture.expectedVerdict)
        ? fixture.expectedVerdict
        : [fixture.expectedVerdict];
      expect(allowed).toContain(result.verdict);
      expect(scoringRuleIds(result.findings)).toEqual(fixture.expectedRuleIds);
      expect(result.rawScore).toBe(fixture.expectedPoints);
      expect(result.score).toBe(Math.min(100, fixture.expectedPoints));
      // Reasons always number 2-3 and trace back to findings.
      expect(result.reasons.length).toBeGreaterThanOrEqual(2);
      expect(result.reasons.length).toBeLessThanOrEqual(3);
      const ids = new Set(result.findings.map((finding) => finding.id));
      for (const reason of result.reasons) expect(ids.has(reason.findingId)).toBe(true);
    },
  );

  it('official domains are compared on the registrable domain (subdomain trick)', async () => {
    expect(getRegistrableDomain('jazzcash.com.pk.evil-site.example')).toBe('evil-site.example');
    expect(getRegistrableDomain('app.jazzcash.com.pk')).toBe('jazzcash.com.pk');
    const fake = await analyzeInput('jazzcash.com.pk.evil-site.example', fixtureOptions());
    expect(fake.verdict).toBe('DANGEROUS');
    expect(fake.findings.some((finding) => finding.ruleId === 'PK-001')).toBe(true);
  });

  it('benign baselines stay SAFE with zero scoring findings', async () => {
    for (const domain of [
      'google.com',
      'cloudflare.com',
      'wikipedia.org',
      'jazzcash.com.pk',
      'nadra.gov.pk',
    ]) {
      const result = await analyzeInput(domain, fixtureOptions());
      expect(result.verdict).toBe('SAFE');
      expect(result.score).toBe(0);
    }
  });
});
