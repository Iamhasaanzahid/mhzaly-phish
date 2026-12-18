import { createRef } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { analyzeInput } from '../lib/analyze';
import { buildComplaintText } from '../lib/complaint';
import { getUi } from '../lib/i18n';
import type { AnalysisResult } from '../lib/types';
import { ResultCard } from '../components/ResultCard';
import { mockOptions, nxdomainDns } from './helpers';

const domain = 'jazzcash-verify-now.example';

async function trapResult(): Promise<AnalysisResult> {
  return analyzeInput(
    'Turant verify karein: http://jazzcash-verify-now.example/login',
    mockOptions({ dns: { [domain]: nxdomainDns(domain) } }),
  );
}

describe('Upgrade 3: Report banayein complaint text', () => {
  it('builds a fully defanged report with verdict, date/time, indicators and one-line rule evidence', async () => {
    const result = await trapResult();
    expect(result.verdict).toBe('DANGEROUS');
    const report = buildComplaintText(result);

    expect(report).toContain('DANGEROUS (80/100)');
    expect(report).toContain(result.createdAt);
    expect(report).toContain('Assalam o Alaikum');
    expect(report).toContain('English: I did not click any link');
    expect(report).toContain('FIA NR3C');
    expect(report).toContain('official website');
    expect(report).toContain('hxxp[:]//');
    expect(report).toContain('jazzcash-verify-now[.]example');
    expect(report).toContain('PK-001');
    expect(report).toContain('PK-002');

    // Fully defanged: no clickable scheme, no raw trap host and no email/phone of any authority.
    expect(report).not.toMatch(/https?:\/\//);
    expect(report).not.toContain('jazzcash-verify-now.example');
    expect(report).not.toMatch(/@|mailto:|tel:/i);
    expect(report).not.toMatch(/(?:\+?92|0)3\d{2}[\s-]?\d{7}/);

    // Rule evidence: one single-line entry per finding.
    const evidenceLines = report
      .split('\n')
      .filter((line) => /^- [A-Z]{2,3}-\d{3} \(\+\d+\): /.test(line));
    expect(evidenceLines).toHaveLength(result.findings.length);
    expect(evidenceLines.some((line) => line.includes('PK-001') && line.includes('[.]'))).toBe(true);
  });

  it('uses the SUSPICIOUS verdict when the score is in that band', async () => {
    const result = await analyzeInput('Apna OTP bata dein', mockOptions());
    expect(result.verdict).toBe('SUSPICIOUS');
    const report = buildComplaintText(result);
    expect(report).toContain('SUSPICIOUS (25/100)');
    expect(report).toContain('PK-002');
    expect(report).not.toMatch(/https?:\/\//);
  });
});

describe('Upgrade 3: Report banayein button', () => {
  it('shows next to Share only for SUSPICIOUS/DANGEROUS and copies with a Copied live confirmation', async () => {
    const writeText = vi.fn(async (_text: string) => undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const safe = await analyzeInput('Kal milte hain, chai pe', mockOptions());
    const ui = getUi('roman');
    const safeRef = createRef<HTMLDivElement>();
    const { unmount } = render(
      <ResultCard
        result={safe}
        sampleLabel={null}
        resultRef={safeRef}
        lang="roman"
        ui={ui}
      />,
    );
    expect(screen.queryByRole('button', { name: /Report banayein/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Share$/ })).toBeInTheDocument();
    unmount();

    const result = await trapResult();
    const ref = createRef<HTMLDivElement>();
    render(
      <ResultCard
        result={result}
        sampleLabel={null}
        resultRef={ref}
        lang="roman"
        ui={ui}
      />,
    );
    expect(screen.getByRole('button', { name: /^Share$/ })).toBeInTheDocument();
    const reportButton = screen.getByRole('button', { name: /Report banayein/i });
    fireEvent.click(reportButton);

    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    const copied = writeText.mock.calls[0]?.[0] as string;
    expect(copied).toBe(buildComplaintText(result));
    expect(copied).toContain('hxxp[:]//');
    expect(copied).not.toMatch(/https?:\/\//);
    const confirmation = await screen.findByText('Copied');
    expect(confirmation).toHaveAttribute('aria-live', 'polite');
    expect(confirmation).toHaveTextContent('Copied');
  });
});
