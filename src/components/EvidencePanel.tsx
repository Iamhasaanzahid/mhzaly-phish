import { useEffect, useRef, useState } from 'react';
import type {
  AnalysisResult,
  DnsRecordResult,
  Finding,
  FindingCategory,
  Indicator,
  Language,
  Provenance,
} from '../lib/types';
import type { UiStrings } from '../lib/i18n';
import { copyText } from '../lib/clipboard';
import { CATEGORY_COLORS } from '../lib/copy';
import { defangIndicator, defangIndicators } from '../lib/defang';
import { provenancePillStyle } from '../lib/provenance';
import { buildMarkdownReport } from '../lib/report';
import { EvidenceGraph } from './EvidenceGraph';
import { CheckIcon, CopyIcon } from './Icons';
import { CopyButton } from './CopyButton';

function dnsStatusLabel(record: DnsRecordResult, ui: UiStrings): string {
  switch (record.status) {
    case 'ok':
      return record.answers.length
        ? `${ui.dnsStatusOk} · ${record.answers.length} answer${record.answers.length === 1 ? '' : 's'}`
        : `${ui.dnsStatusOk} · ${ui.dnsNoRecords}`;
    case 'nxdomain':
      return 'NXDOMAIN';
    case 'unavailable':
      return /timeout|abort/i.test(record.error ?? '')
        ? ui.dnsTimeout
        : ui.dnsCheckUnavailable;
    case 'skipped':
      return ui.dnsSkipped;
  }
}

function dnsStatusClass(record: DnsRecordResult): string {
  switch (record.status) {
    case 'ok':
      return 'text-safe';
    case 'nxdomain':
      return 'text-dangerous';
    case 'unavailable':
      return 'text-suspicious';
    case 'skipped':
      return 'text-muted';
  }
}

function providerName(record: DnsRecordResult): string | null {
  if (record.provider === 'cloudflare') return 'Cloudflare DoH';
  if (record.provider === 'google') return 'Google DoH';
  return null;
}

function ScoreWaterfall({ result, ui, urdu }: { result: AnalysisResult; ui: UiStrings; urdu: boolean }) {
  const scoring = result.scoringFindings;
  const denominator = Math.max(result.rawScore, 100);
  return (
    <div>
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className={`font-mono text-[9px] uppercase tracking-[0.14em] text-muted ${urdu ? 'font-urdu text-[11px] tracking-normal' : ''}`}>
            {ui.waterfall}
          </p>
          <p className={`mt-1 text-xs text-mist ${urdu ? 'font-urdu' : ''}`}>
            {result.rawScore > 100 ? ui.rawClamped(result.rawScore) : ui.rawScoreLabel(result.rawScore)}
          </p>
        </div>
        <div className="text-end" dir="ltr">
          <span className="mono text-2xl font-bold tabular text-white">{result.score}</span>
          <span className="mono ml-1 text-[10px] text-muted">/100</span>
        </div>
      </div>
      <div
        dir="ltr"
        className="relative mt-3 h-3.5 overflow-hidden rounded-full border border-white/10 bg-ink"
        role="img"
        aria-label={ui.waterfallAria(result.score)}
      >
        <div className="absolute inset-0 flex">
          {scoring.map((finding) => {
            const width = (finding.points / denominator) * 100;
            return (
              <span
                key={finding.id}
                className="risk-segment h-full border-r border-ink/50 last:border-r-0"
                style={{ width: `${width}%`, backgroundColor: CATEGORY_COLORS[finding.category] }}
                title={`${finding.ruleId} +${finding.points}`}
              />
            );
          })}
        </div>
        <span className="absolute inset-y-0 left-1/4 w-px bg-white/20" aria-hidden="true" />
        <span className="absolute inset-y-0 left-1/2 w-px bg-white/30" aria-hidden="true" />
      </div>
      <div
        dir="ltr"
        className="mt-1.5 flex justify-between font-mono text-[8px] uppercase tracking-wider text-muted"
      >
        <span>0 {ui.legendSafe}</span>
        <span>25</span>
        <span>50 {ui.legendDanger}</span>
        <span>100</span>
      </div>
      <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5">
        {scoring.map((finding) => (
          <span key={finding.id} className="flex items-center gap-1.5 text-[10px] text-mist" dir="ltr">
            <span
              className="h-2 w-2 rounded-[2px]"
              style={{ backgroundColor: CATEGORY_COLORS[finding.category as FindingCategory] }}
              aria-hidden="true"
            />
            <span className="mono text-[9px] text-white/80">{finding.ruleId}</span>
            <span className="mono text-[9px] text-muted">+{finding.points}</span>
          </span>
        ))}
        {scoring.length === 0 && (
          <span className={`text-[10px] text-muted ${urdu ? 'font-urdu' : ''}`}>{ui.noScoring}</span>
        )}
      </div>
    </div>
  );
}

function LedgerTable({ findings, ui }: { findings: Finding[]; ui: UiStrings }) {
  return (
    <div className="mt-2.5 overflow-hidden rounded-xl border border-white/[0.07] bg-card/70" dir="ltr">
      <table className="block w-full border-collapse text-left sm:table">
        <caption className="sr-only">{ui.ruleLedger}</caption>
        <thead className="hidden sm:table-header-group">
          <tr className="border-b border-white/[0.07] bg-white/[0.02]">
            <th scope="col" className="w-[112px] px-3 py-2 font-mono text-[9px] font-medium uppercase tracking-[0.12em] text-muted">
              Rule
            </th>
            <th scope="col" className="px-3 py-2 font-mono text-[9px] font-medium uppercase tracking-[0.12em] text-muted">
              Finding &amp; evidence
            </th>
            <th scope="col" className="w-[136px] px-3 py-2 font-mono text-[9px] font-medium uppercase tracking-[0.12em] text-muted">
              Provenance
            </th>
          </tr>
        </thead>
        <tbody className="block divide-y divide-white/[0.06] sm:table-row-group">
          {findings.map((finding) => (
            <tr key={finding.id} className="grid gap-2 p-3 align-top sm:table-row sm:p-0">
              <td className="block align-top sm:table-cell sm:px-3 sm:py-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mono text-[11px] font-semibold text-accent">{finding.ruleId}</span>
                  <span
                    className={`mono inline-flex rounded-md border px-1.5 py-0.5 text-[10px] tabular ${
                      finding.points > 0
                        ? 'border-accent/25 bg-accent/[0.07] text-accent'
                        : 'border-white/10 bg-white/[0.03] text-muted'
                    }`}
                  >
                    +{finding.points}
                  </span>
                </div>
                <span className="mono mt-1 block text-[9px] uppercase tracking-wider text-muted">
                  {finding.id}
                </span>
              </td>
              <td className="block min-w-0 align-top sm:table-cell sm:px-3 sm:py-3">
                <p className="text-xs font-medium leading-relaxed text-white/90">{finding.title}</p>
                <p className="mono mt-1 break-words text-[10.5px] leading-relaxed text-mist">
                  {finding.evidence}
                </p>
              </td>
              <td className="block align-top sm:table-cell sm:px-3 sm:py-3">
                <span
                  className="mono inline-flex rounded-full border px-2 py-0.5 text-[8.5px] uppercase tracking-[0.08em]"
                  style={provenancePillStyle(finding.provenance as Provenance)}
                >
                  {finding.provenance}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DnsPanel({ result, ui, urdu }: { result: AnalysisResult; ui: UiStrings; urdu: boolean }) {
  if (result.dns.length === 0) {
    return (
      <p className={`rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-3 text-xs text-muted ${urdu ? 'font-urdu leading-loose' : ''}`}>
        {ui.noDomain}
      </p>
    );
  }
  const hasSkipped = result.dns.some((domain) => domain.a.status === 'skipped');
  return (
    <div className="space-y-3">
      {hasSkipped && (
        <p className={`rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2 text-[10px] leading-relaxed text-muted ${urdu ? 'font-urdu leading-loose' : ''}`}>
          {ui.dnsSkippedNote}
        </p>
      )}
      {result.dns.map((domain) => (
        <div key={domain.domain} className="rounded-xl border border-white/[0.07] bg-ink/60 p-3" dir="ltr">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="mono break-all text-[11px] font-semibold text-white">{domain.domain}</span>
            <span className="mono text-[8px] uppercase tracking-[0.12em] text-muted">{ui.dnsLiveDoh}</span>
          </div>
          <div className="mt-2.5 divide-y divide-white/[0.05]">
            {(
              [
                ['A', domain.a],
                ['MX', domain.mx],
                ['TXT', domain.txt],
                ['_dmarc', domain.dmarc],
              ] as const
            ).map(([label, record]) => (
              <div
                key={label}
                className="grid gap-1 py-2 sm:grid-cols-[54px_1fr_auto] sm:items-start sm:gap-3"
              >
                <span className="mono text-[10px] text-muted">{label}</span>
                <div className="min-w-0">
                  {record.status === 'ok' && record.answers.length > 0 ? (
                    <div className="space-y-0.5">
                      {record.answers.slice(0, 4).map((answer, index) => (
                        <p
                          key={`${answer}-${index}`}
                          className="mono break-all text-[10px] leading-relaxed text-mist"
                          title={answer}
                        >
                          {answer}
                        </p>
                      ))}
                      {record.answers.length > 4 && (
                        <p className="mono text-[9px] text-muted">
                          +{record.answers.length - 4} more record(s)
                        </p>
                      )}
                    </div>
                  ) : record.status === 'unavailable' || record.status === 'skipped' ? (
                    <p className="mono break-words text-[10px] leading-relaxed text-muted">
                      {record.error ?? ui.dnsCheckUnavailable}
                    </p>
                  ) : (
                    <p className="mono text-[10px] text-muted">{ui.dnsNoRecords}</p>
                  )}
                </div>
                <span
                  className={`mono text-[8px] uppercase tracking-[0.1em] sm:text-right ${dnsStatusClass(record)}`}
                >
                  {dnsStatusLabel(record, ui)}
                  {record.status === 'unavailable' && (
                    <span className="sr-only"> {ui.dnsCheckUnavailable}</span>
                  )}
                  {providerName(record) && (
                    <span className="mt-1 block text-[8px] normal-case tracking-normal text-muted">
                      {providerName(record)}
                    </span>
                  )}
                </span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function RdapPanel({ result, ui, urdu }: { result: AnalysisResult; ui: UiStrings; urdu: boolean }) {
  if (result.rdap.length === 0) return null;
  return (
    <div className="space-y-2" dir="ltr">
      {result.rdap.map((rdap) => {
        const unavailable = rdap.status === 'unavailable';
        const status =
          rdap.status === 'ok' && typeof rdap.ageDays === 'number'
            ? ui.rdapAgeLabel(rdap.ageDays)
            : unavailable
              ? ui.dnsCheckUnavailable
              : rdap.status === 'skipped'
                ? ui.rdapSkipped
                : ui.rdapNotAvailable;
        return (
          <div
            key={rdap.domain}
            className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-white/[0.07] bg-ink/60 px-3 py-2"
          >
            <span className="mono min-w-0 break-all text-[11px] font-semibold text-white">
              {rdap.domain}
            </span>
            <span
              className={`mono text-[8px] uppercase tracking-[0.1em] ${
                rdap.status === 'ok'
                  ? 'text-safe'
                  : unavailable
                    ? 'text-suspicious'
                    : 'text-muted'
              }`}
            >
              {status}
            </span>
            {rdap.status !== 'ok' && (rdap.error || unavailable) && (
              <span className={`mono w-full break-words text-[9px] leading-relaxed text-muted ${urdu ? 'font-urdu text-[10px]' : ''}`}>
                {rdap.error ?? ui.dnsCheckUnavailable}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

function IndicatorChip({ indicator, ui, urdu }: { indicator: Indicator; ui: UiStrings; urdu: boolean }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, []);

  const handleCopy = async () => {
    const ok = await copyText(defangIndicator(indicator));
    setCopied(ok);
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      aria-label={`${ui.copy} ${indicator.type}: ${defangIndicator(indicator)}`}
      title={`${ui.copy} · ${defangIndicator(indicator)}`}
      className={`focus-ring inline-flex min-h-[44px] max-w-full items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-left transition-colors hover:border-accent/40 hover:bg-accent/[0.06] ${urdu ? 'font-urdu' : ''}`}
    >
      <span className="min-w-0">
        <span className="mono block text-[8px] uppercase tracking-[0.12em] text-accent">
          {indicator.type}
        </span>
        <span className="mono mt-0.5 block break-all text-[10px] text-mist">
          {indicator.value}
        </span>
      </span>
      <span className={`shrink-0 ${copied ? 'text-safe' : 'text-muted'}`} aria-hidden="true">
        {copied ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
      </span>
    </button>
  );
}

function IndicatorsPanel({ result, ui, urdu }: { result: AnalysisResult; ui: UiStrings; urdu: boolean }) {
  if (result.indicators.length === 0) {
    return (
      <p className={`rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-3 text-xs text-muted ${urdu ? 'font-urdu leading-loose' : ''}`}>
        {ui.noIndicators}
      </p>
    );
  }
  return (
    <div>
      <div className="mb-2.5 flex items-center justify-end gap-2">
        <CopyButton
          text={defangIndicators(result.indicators)}
          label={ui.copyIndicators}
          copiedLabel={ui.copied}
          failedLabel={ui.copyFailed}
        />
      </div>
      <div className="flex flex-wrap gap-2" dir="ltr">
        {result.indicators.map((indicator, index) => (
          <IndicatorChip
            key={`${indicator.type}-${indicator.normalized}-${index}`}
            indicator={indicator}
            ui={ui}
            urdu={urdu}
          />
        ))}
      </div>
    </div>
  );
}

interface EvidencePanelProps {
  result: AnalysisResult;
  lang: Language;
  ui: UiStrings;
  aiExplanation?: string | null;
}

export function EvidencePanel({ result, lang, ui, aiExplanation }: EvidencePanelProps) {
  const liveCount = result.findings.filter(
    (finding) => finding.provenance === 'LIVE SIGNAL',
  ).length;
  const urdu = lang === 'urdu';
  const urduClass = urdu ? 'font-urdu' : '';
  return (
    <div className="border-t border-white/[0.07] bg-[#05080F] p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
            <h3 className={`font-mono text-[11px] uppercase tracking-[0.18em] text-accent ${urduClass} ${urdu ? 'text-sm tracking-normal' : ''}`}>
              {ui.warRoom}
            </h3>
          </div>
          <p className={`mt-1 text-xs leading-relaxed text-muted ${urduClass} ${urdu ? 'leading-loose' : ''}`}>
            {ui.evidenceIntro}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-1.5" dir="ltr">
          <span className="mono rounded-full border border-safe/25 bg-safe/[0.07] px-2 py-0.5 text-[8px] uppercase tracking-[0.1em] text-safe">
            {ui.liveCount(liveCount)}
          </span>
          <span className="mono rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[8px] uppercase tracking-[0.1em] text-mist">
            {ui.findingsCount(result.findings.length)}
          </span>
        </div>
      </div>

      <div className="mt-3 flex justify-end">
        <CopyButton
          text={buildMarkdownReport(result, lang, aiExplanation ?? undefined)}
          label={ui.copyReport}
          copiedLabel={ui.copied}
          failedLabel={ui.copyFailed}
        />
      </div>

      <div className="mt-4 rounded-xl border border-white/[0.07] bg-card/80 p-3.5" dir="ltr">
        <ScoreWaterfall result={result} ui={ui} urdu={urdu} />
      </div>

      <div className="mt-5 rounded-xl border border-white/[0.07] bg-card/60 p-3.5" dir="ltr">
        <EvidenceGraph result={result} lang={lang} ui={ui} />
      </div>

      <div className="mt-5">
        <h4 className={`font-mono text-[9px] uppercase tracking-[0.16em] text-muted ${urduClass} ${urdu ? 'text-[11px] tracking-normal' : ''}`}>
          {ui.ruleLedger}
        </h4>
        <LedgerTable findings={result.findings} ui={ui} />
      </div>

      <div className="mt-5 grid gap-5">
        <div>
          <h4 className={`font-mono text-[9px] uppercase tracking-[0.16em] text-muted ${urduClass} ${urdu ? 'text-[11px] tracking-normal' : ''}`}>
            {ui.dnsHeading}
          </h4>
          <div className="mt-2.5">
            <DnsPanel result={result} ui={ui} urdu={urdu} />
          </div>
        </div>
        {result.rdap.length > 0 && (
          <div>
            <h4 className={`font-mono text-[9px] uppercase tracking-[0.16em] text-muted ${urduClass} ${urdu ? 'text-[11px] tracking-normal' : ''}`}>
              {ui.rdapHeading}
            </h4>
            <div className="mt-2.5">
              <RdapPanel result={result} ui={ui} urdu={urdu} />
            </div>
          </div>
        )}
        <div>
          <h4 className={`font-mono text-[9px] uppercase tracking-[0.16em] text-muted ${urduClass} ${urdu ? 'text-[11px] tracking-normal' : ''}`}>
            {ui.indicatorsHeading}
          </h4>
          <div className="mt-2.5">
            <IndicatorsPanel result={result} ui={ui} urdu={urdu} />
          </div>
        </div>
      </div>

      <p className={`mt-5 border-t border-white/[0.06] pt-3 text-[10px] leading-relaxed text-muted ${urduClass} ${urdu ? 'leading-loose' : ''}`}>
        {ui.evidenceNote}
      </p>
    </div>
  );
}
