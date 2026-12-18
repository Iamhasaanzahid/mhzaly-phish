import { defangIndicator, defangText } from './defang';
import type { AnalysisResult } from './types';

function oneLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Short ready-to-send complaint/report text (Roman Urdu body + one English
 * line) for a bank/telecom complaint or FIA NR3C. Every URL/domain/IP is
 * defanged (`hxxp`, `[.]`) so the report can never be clicked by accident.
 * It contains NO phone number or email address for any authority; instead it
 * tells the user to verify the official contact on the organization's own
 * website.
 */
export function buildComplaintText(result: AnalysisResult): string {
  const lines: string[] = [];
  lines.push('MHZALY phishing report — bank/telco/FIA NR3C ke liye');
  lines.push(`Verdict: ${result.verdict} (${result.score}/100)`);
  lines.push(`Tareekh/waqt: ${result.createdAt}`);
  lines.push('');
  lines.push(
    `Assalam o Alaikum, mujhe yeh message/link suspicious mila hai. MHZALY ka verdict ${result.verdict} (${result.score}/100) hai. Meherbani kar ke ise check karein aur munasib karwayi karein.`,
  );
  lines.push(
    'English: I did not click any link and did not share any OTP, PIN, CNIC or card number.',
  );
  lines.push('');
  lines.push('Indicators (defanged):');
  const indicators = Array.from(new Set(result.indicators.map((item) => defangIndicator(item))));
  if (indicators.length > 0) {
    for (const indicator of indicators) {
      lines.push(`- ${defangText(oneLine(indicator))}`);
    }
  } else {
    lines.push('- Koi URL, domain ya IP nahi mila.');
  }
  lines.push('');
  lines.push('Rule evidence:');
  if (result.findings.length > 0) {
    for (const finding of result.findings) {
      lines.push(
        `- ${finding.ruleId} (+${finding.points}): ${defangText(oneLine(finding.evidence))}`,
      );
    }
  } else {
    lines.push('- Koi rule finding nahi mila.');
  }
  lines.push('');
  lines.push(
    'Rabta: Apne bank, telecom company ya FIA NR3C ka official number/email unki apni official website par khud dhoondein; is message se diya gaya contact use na karein.',
  );
  lines.push(
    'Note: aakhri faisla authority ka hoga; MHZALY sirf ek madadgar tool hai.',
  );
  return lines.join('\n');
}
