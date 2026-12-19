import { sanitizeAiOutput } from './ai';
import { defangIndicator, defangText } from './defang';
import { getUi, localized } from './i18n';
import type {
  AnalysisResult,
  DnsRecordResult,
  Language,
  Provenance,
} from './types';

/** Every non-empty report line carries one of these provenance tags. */
export const REPORT_PROVENANCE_TAGS: Provenance[] = [
  'LIVE SIGNAL',
  'RULE MATCH',
  'SIMULATED',
];

function oneLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** Defang URLs/domains/IPs and neutralise angle brackets for safe Markdown. */
export function reportSafe(text: string): string {
  return oneLine(defangText(text))
    .replace(/</g, '‹')
    .replace(/>/g, '›');
}

function tag(provenance: Provenance, text: string): string {
  return `[${provenance}] ${text}`;
}

function dnsRecordSummary(record: DnsRecordResult): string {
  const provider =
    record.provider === 'cloudflare'
      ? ' (Cloudflare DoH)'
      : record.provider === 'google'
        ? ' (Google DoH)'
        : '';
  if (record.status === 'ok') {
    const answers = record.answers.length
      ? record.answers.map(reportSafe).join(', ')
      : 'no records';
    return `ok: ${answers}${provider}`;
  }
  if (record.status === 'nxdomain') return `NXDOMAIN${provider}`;
  if (record.status === 'skipped') return `skipped${record.error ? `: ${reportSafe(record.error)}` : ''}`;
  return `unavailable${record.error ? `: ${reportSafe(record.error)}` : ''}`;
}

/**
 * Build a Markdown report for the current result.
 *
 * - Every indicator, URL, domain, IP and evidence snippet is defanged.
 * - Every non-empty content line starts with a provenance tag ([LIVE SIGNAL], [RULE MATCH] or [SIMULATED]); Markdown headings carry the tag after `#`/`##` (for example `## [SIMULATED] Kyun?`), and optional AI explanation lines are tagged `[AI-GENERATED]`.
 *   [LIVE SIGNAL], [RULE MATCH] or [SIMULATED].
 */
export function buildMarkdownReport(
  result: AnalysisResult,
  lang: Language,
  aiExplanation?: string,
): string {
  const ui = getUi(lang);
  const overall: Provenance = result.provenance;
  const local: Provenance = result.simulated ? 'SIMULATED' : 'RULE MATCH';
  const lines: string[] = [];

  const push = (provenance: Provenance, text: string) => {
    lines.push(tag(provenance, text));
  };
  const blank = () => {
    lines.push('');
  };

  lines.push(
    `# ${tag(overall, `MHZALY report — ${result.verdict} (${result.score}/100)`)}`,
  );
  push(overall, `Verdict: ${result.verdict}`);
  push(overall, `Score: ${result.score}/100`);
  push(overall, `Input kind: ${result.inputKind}`);
  push(overall, `Checked at: ${result.createdAt}`);
  push(overall, `Provenance: ${overall}`);
  if (result.simulated) {
    push('SIMULATED', 'Simulated demo — scripted input, DNS/RDAP results are not live.');
  }
  if (result.truncated) {
    push(overall, `Input was longer than 8 KB and was truncated to ${result.inputBytes} bytes.`);
  }
  push(overall, `Headline: ${reportSafe(localized(result.headline, lang))}`);

  blank();
  lines.push(`## ${tag(overall, `${ui.why} (${result.reasons.length})`)}`);
  result.reasons.forEach((reason, index) => {
    push(
      reason.provenance,
      `${index + 1}. ${reportSafe(localized(reason.text, lang))} [${reason.ruleId} +${reason.points}] → ${reason.findingId}`,
    );
  });
  if (result.reasons.length === 0) {
    push(overall, 'No reason lines.');
  }

  blank();
  lines.push(`## ${tag(local, ui.whatToDo)}`);
  push(local, reportSafe(localized(result.advice, lang)));

  blank();
  lines.push(`## ${tag(overall, ui.ruleLedger)}`);
  result.findings.forEach((finding) => {
    push(
      finding.provenance,
      `${finding.ruleId} +${finding.points} ${finding.id} — ${reportSafe(finding.title)} — evidence: ${reportSafe(finding.evidence)}`,
    );
  });
  if (result.findings.length === 0) {
    push(overall, 'No findings were recorded.');
  }

  blank();
  lines.push(`## ${tag(result.simulated ? 'SIMULATED' : 'LIVE SIGNAL', ui.dnsHeading)}`);
  if (result.dns.length === 0) {
    push(result.simulated ? 'SIMULATED' : 'LIVE SIGNAL', ui.noDomain);
  } else {
    result.dns.forEach((domain) => {
      const domainTag: Provenance = result.simulated ? 'SIMULATED' : 'LIVE SIGNAL';
      const domainName = reportSafe(domain.domain);
      push(domainTag, `${domainName} A ${dnsRecordSummary(domain.a)}`);
      push(domainTag, `${domainName} MX ${dnsRecordSummary(domain.mx)}`);
      push(domainTag, `${domainName} TXT ${dnsRecordSummary(domain.txt)}`);
      push(domainTag, `${domainName} _dmarc ${dnsRecordSummary(domain.dmarc)}`);
    });
  }

  if (result.rdap.length > 0) {
    blank();
    lines.push(`## ${tag(result.simulated ? 'SIMULATED' : 'LIVE SIGNAL', 'RDAP · domain age')}`);
    result.rdap.forEach((rdap) => {
      const rdapTag: Provenance = result.simulated ? 'SIMULATED' : 'LIVE SIGNAL';
      const name = reportSafe(rdap.domain);
      if (rdap.status === 'ok' && typeof rdap.ageDays === 'number') {
        push(
          rdapTag,
          `${name} registered ${rdap.ageDays} day(s) ago${rdap.registeredAt ? ` (${rdap.registeredAt})` : ''}`,
        );
      } else {
        push(rdapTag, `${name} ${rdap.status}${rdap.error ? `: ${reportSafe(rdap.error)}` : ''}`);
      }
    });
  }

  blank();
  lines.push(`## ${tag(local, ui.indicatorsHeading)}`);
  if (result.indicators.length === 0) {
    push(local, ui.noIndicators);
  } else {
    result.indicators.forEach((indicator) => {
      push(local, `${indicator.type}: ${defangIndicator(indicator)}`);
    });
  }

  const aiText = sanitizeAiOutput(aiExplanation ?? '');
  if (aiText) {
    blank();
    lines.push('## [AI-GENERATED] AI explanation (not part of verdict or scoring)');
    push(overall, 'The AI section below is generated text, clearly labelled AI-GENERATED. It is untrusted plain text, excluded from scoring, findings and the rule ledger, and cannot change the verdict.');
    aiText.split('\n').forEach((line) => {
      lines.push(`[AI-GENERATED] ${reportSafe(line)}`);
    });
  }

  blank();
  push(overall, `${ui.cardCheckedWith} · mhzaly-phish.pages.dev`);
  push(overall, ui.footerNote);

  return lines.join('\n');
}
