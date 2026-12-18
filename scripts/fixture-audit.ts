import { analyzeInput } from '../src/lib/analyze';
import type { DnsDomainResult, RuleId, Verdict } from '../src/lib/types';
import { FIXTURES } from '../tests/fixtures';
import { mockOptions, nxdomainDns, resolvedDns } from '../src/test/helpers';

const RESERVED = /(?:^|\.)(?:example|invalid|test)$/i;

const options = mockOptions({
  lookupDomain: async (domain: string): Promise<DnsDomainResult> =>
    RESERVED.test(domain) ? nxdomainDns(domain) : resolvedDns(domain),
});

let failures = 0;
const rows: string[] = [];
const pad = (value: string | number, width: number) => String(value).padEnd(width);

function scoringRuleIds(findings: { ruleId: RuleId; points: number }[]): RuleId[] {
  return Array.from(
    new Set(findings.filter((finding) => finding.points > 0).map((finding) => finding.ruleId)),
  );
}

function record(name: string, expected: string, actual: string, pass: boolean): void {
  if (!pass) failures += 1;
  rows.push(
    `| ${pad(name, 26)} | ${pad(expected, 34)} | ${pad(actual, 38)} | ${pass ? 'PASS' : 'FAIL'} |`,
  );
}

async function checkFixture(fixture: (typeof FIXTURES)[number]): Promise<void> {
  const result = await analyzeInput(fixture.input, options);
  const allowed: Verdict[] = Array.isArray(fixture.expectedVerdict)
    ? fixture.expectedVerdict
    : [fixture.expectedVerdict];
  const ruleIds = scoringRuleIds(result.findings);
  const pass =
    allowed.includes(result.verdict) &&
    JSON.stringify(ruleIds) === JSON.stringify(fixture.expectedRuleIds) &&
    result.rawScore === fixture.expectedPoints &&
    result.score === Math.min(100, fixture.expectedPoints) &&
    result.reasons.length >= 2 &&
    result.reasons.length <= 3;
  record(
    fixture.id,
    `${allowed.join('/')} ${fixture.expectedPoints} [${fixture.expectedRuleIds.join(' ')}]`,
    `${result.verdict} ${result.score} [${ruleIds.join(' ')}]`,
    pass,
  );
}

await (async () => {
  for (const fixture of FIXTURES) await checkFixture(fixture);

  // Extra baseline / false-positive guards required by the product spec.
  for (const domain of ['google.com', 'cloudflare.com', 'wikipedia.org', 'jazzcash.com.pk', 'nadra.gov.pk']) {
    const result = await analyzeInput(domain, options);
    record(
      `baseline:${domain}`,
      'SAFE 0',
      `${result.verdict} ${result.score}`,
      result.verdict === 'SAFE' && result.score === 0,
    );
  }
  for (const host of ['jazzy.com', 'mcbride.com']) {
    const result = await analyzeInput(host, options);
    record(
      `benign:${host}`,
      'SAFE 0',
      `${result.verdict} ${result.score}`,
      result.verdict === 'SAFE' && result.score === 0,
    );
  }
  for (const host of ['example.pk', 'example.com.pk', 'example.gov.pk', 'example.edu.pk', 'example.xyz.pk']) {
    const result = await analyzeInput(host, options);
    const dom004 = result.findings.some((finding) => finding.ruleId === 'DOM-004');
    record(
      `pk-family:${host}`,
      'no DOM-004 SAFE 0',
      `${result.verdict} ${result.score}${dom004 ? ' DOM-004' : ''}`,
      !dom004 && result.verdict === 'SAFE' && result.score === 0,
    );
  }

  console.log('\nFIXTURE SELF-AUDIT (' + new Date().toISOString() + ')');
  console.log('| Fixture / Check            | Expected                           | Actual                                 | Result |');
  console.log('| -------------------------- | ---------------------------------- | -------------------------------------- | ------ |');
  for (const row of rows) console.log(row);
  console.log(`\nTOTAL: ${rows.length} checks, ${rows.length - failures} PASS, ${failures} FAIL`);
  if (failures > 0) process.exitCode = 1;
})();
