import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from 'react';
import type { AnalysisResult, Language } from '../lib/types';
import type { UiStrings } from '../lib/i18n';
import { localized, secondaryLocalized } from '../lib/i18n';
import { copyText } from '../lib/clipboard';
import { buildComplaintText } from '../lib/complaint';
import { SAFE_GUARANTEE, VERDICT_META } from '../lib/copy';
import { provenancePillStyle } from '../lib/provenance';
import { AlertIcon, ChevronDownIcon, CopyIcon, ShareIcon, ShieldIcon } from './Icons';

const LazyEvidencePanel = lazy(() =>
  import('./EvidencePanel').then((module) => ({ default: module.EvidencePanel })),
);
const LazyShareModal = lazy(() =>
  import('./ShareModal').then((module) => ({ default: module.ShareModal })),
);
const LazyAiExplain = lazy(() =>
  import('./AiExplain').then((module) => ({ default: module.AiExplain })),
);

interface ResultCardProps {
  result: AnalysisResult;
  sampleLabel: string | null;
  resultRef: RefObject<HTMLDivElement>;
  lang: Language;
  ui: UiStrings;
}

export function ResultCard({ result, sampleLabel, resultRef, lang, ui }: ResultCardProps) {
  const [showEvidence, setShowEvidence] = useState(false);
  const [evidenceOpened, setEvidenceOpened] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [aiExplanation, setAiExplanation] = useState<string | null>(null);
  const [reportState, setReportState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const reportTimer = useRef<number | null>(null);
  const meta = VERDICT_META[result.verdict];
  const canReport = result.verdict === 'SUSPICIOUS' || result.verdict === 'DANGEROUS';
  const urdu = lang === 'urdu';
  const urduClass = urdu ? 'font-urdu' : '';
  const style = {
    '--verdict-color': meta.color,
    borderLeftColor: meta.color,
    borderLeftWidth: '6px',
    borderLeftStyle: 'solid',
  } as CSSProperties;

  useEffect(() => {
    setShowEvidence(false);
    setEvidenceOpened(false);
    setShareOpen(false);
    setAiExplanation(null);
    setReportState('idle');
    if (reportTimer.current !== null) {
      window.clearTimeout(reportTimer.current);
      reportTimer.current = null;
    }
  }, [result.id]);

  useEffect(() => {
    return () => {
      if (reportTimer.current !== null) window.clearTimeout(reportTimer.current);
    };
  }, []);

  const primaryHeadline = localized(result.headline, lang);
  const secondaryHeadline = secondaryLocalized(result.headline, lang);
  const primaryAdvice = localized(result.advice, lang);
  const secondaryAdvice = secondaryLocalized(result.advice, lang);
  const VerdictIcon = result.verdict === 'SAFE' ? ShieldIcon : AlertIcon;

  const handleToggleEvidence = () => {
    if (!showEvidence) setEvidenceOpened(true);
    setShowEvidence((value) => !value);
  };

  const handleReport = async () => {
    const ok = await copyText(buildComplaintText(result));
    setReportState(ok ? 'copied' : 'failed');
    if (reportTimer.current !== null) window.clearTimeout(reportTimer.current);
    reportTimer.current = window.setTimeout(() => setReportState('idle'), 2000);
  };

  return (
    <div ref={resultRef} tabIndex={-1} className="mt-5 scroll-mt-24 verdict-reveal lg:mt-0">
      <section
        role="status"
        aria-live="polite"
        aria-label={ui.verdictAria(result.verdict, result.score)}
        className="card verdict-glow overflow-hidden"
        style={style}
      >
        <div className="p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`mono text-[9px] uppercase tracking-[0.16em] text-muted ${urdu ? 'font-urdu text-[11px] tracking-normal' : ''}`}>
              {ui.verdictWord} · {result.inputKind}
            </span>
            {sampleLabel && (
              <span className={`mono rounded-full border border-accent/30 bg-accent/[0.08] px-2 py-0.5 text-[8px] uppercase tracking-[0.1em] text-accent ${urdu ? 'font-urdu text-[10px] tracking-normal' : ''}`}>
                {ui.sampleInputBadge}
              </span>
            )}
            {result.simulated && (
              <span
                className="mono rounded-full border px-2 py-0.5 text-[8px] font-semibold uppercase tracking-[0.1em]"
                style={provenancePillStyle('SIMULATED')}
              >
                {ui.simulatedBadge}
              </span>
            )}
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border"
                style={{ color: meta.color, backgroundColor: meta.bg, borderColor: meta.border }}
                aria-hidden="true"
              >
                <VerdictIcon size={25} />
              </span>
              <h2
                className={`font-bold leading-none tracking-tight ${urdu ? 'font-urdu text-[28px] leading-[1.5]' : 'text-[28px]'}`}
                style={{ color: meta.color }}
              >
                {result.verdict}
              </h2>
            </div>
            <div dir="ltr" className="mono whitespace-nowrap text-[13px] text-mist">
              {ui.scoreLabel}{' '}
              <span className="text-xl font-bold tabular text-white">{result.score}</span>/100
            </div>
          </div>

          <p className={`mt-3 font-semibold text-white ${urdu ? 'urdu text-base' : 'text-base leading-snug'}`}>
            {primaryHeadline}
          </p>
          {result.verdict === 'SAFE' && (
            <p className={`mt-1 text-sm leading-relaxed text-mist ${urduClass} ${urdu ? 'leading-loose' : ''}`}>
              {localized(SAFE_GUARANTEE, lang)}
            </p>
          )}
          <p
            dir={lang === 'english' ? undefined : 'ltr'}
            className={`mt-1 text-xs leading-relaxed text-muted ${
              urdu ? 'text-left' : ''
            } ${lang === 'english' && secondaryHeadline.lang === 'roman' ? 'italic' : ''}`}
          >
            {secondaryHeadline.text}
          </p>

          <div
            className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/[0.07]"
            role="img"
            aria-label={ui.riskAria(result.score)}
          >
            <div
              className="h-full rounded-full transition-[width] duration-500"
              style={{ width: `${Math.max(result.score, 2)}%`, backgroundColor: meta.color }}
            />
          </div>

          <div className="mt-4 flex items-center justify-between gap-2">
            <h3 className={`font-mono text-[9px] uppercase tracking-[0.16em] text-muted ${urdu ? 'font-urdu text-[11px] tracking-normal' : ''}`}>
              {ui.why} · {ui.reasonsOne(result.reasons.length)}
            </h3>
            <span className={`mono text-[9px] text-muted ${urdu ? 'font-urdu text-[10px]' : ''}`}>
              {ui.scoringOne(result.scoringFindings.length)}
            </span>
          </div>

          <ol className="mt-2 space-y-2">
            {result.reasons.map((reason, index) => {
              const primary = localized(reason.text, lang);
              const secondary = secondaryLocalized(reason.text, lang);
              return (
                <li
                  key={`${reason.findingId}-${index}`}
                  className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-3"
                >
                  <div className="flex gap-2.5">
                    <span className="mono mt-0.5 shrink-0 text-[10px] tabular text-accent">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p
                        className={
                          lang === 'urdu'
                            ? 'urdu text-base font-semibold text-white'
                            : 'text-base font-medium leading-relaxed text-white/95'
                        }
                      >
                        {primary}
                      </p>
                      <p
                        dir={lang === 'english' && secondary.lang === 'roman' ? undefined : 'ltr'}
                        className={`mt-1 text-xs leading-relaxed text-mist ${
                          lang === 'urdu' ? 'text-left' : ''
                        } ${lang === 'english' && secondary.lang === 'roman' ? 'italic' : ''}`}
                      >
                        {secondary.text}
                      </p>
                      <div
                        dir="ltr"
                        className="mt-2 flex flex-wrap items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.06em]"
                      >
                        <span className="rounded border border-accent/20 bg-accent/[0.06] px-1.5 py-0.5 text-accent">
                          {reason.ruleId}
                        </span>
                        <span className="text-mist">+{reason.points} pts</span>
                        <span
                          className="rounded-full border px-1.5 py-0.5 text-[8px]"
                          style={provenancePillStyle(reason.provenance)}
                        >
                          {reason.provenance}
                        </span>
                        <span className="text-muted">→ {reason.findingId}</span>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>

          <div className="mt-4 rounded-xl border border-accent/20 bg-accent/[0.045] p-3.5">
            <div className="flex items-center gap-2">
              <ShieldIcon size={16} className="shrink-0 text-accent" />
              <h3 className={`font-mono text-[10px] uppercase tracking-[0.16em] text-accent ${urdu ? 'font-urdu text-xs tracking-normal' : ''}`}>
                {ui.whatToDo}
              </h3>
            </div>
            <p className={urdu ? 'urdu mt-2 text-base font-medium text-white/95' : 'mt-2 text-sm font-medium leading-relaxed text-white/90'}>
              {primaryAdvice}
            </p>
            <p
              dir={lang === 'english' ? undefined : 'ltr'}
              className={`mt-1.5 text-xs leading-relaxed text-mist ${urdu ? 'text-left' : ''} ${
                lang === 'english' && secondaryAdvice.lang === 'roman' ? 'italic' : ''
              }`}
            >
              {secondaryAdvice.text}
            </p>
          </div>

          {result.truncated && (
            <div className={`mt-3 flex items-start gap-2 rounded-xl border border-suspicious/25 bg-suspicious/[0.07] px-3 py-2 text-[11px] leading-relaxed text-suspicious ${urduClass}`}>
              <AlertIcon size={14} className="mt-0.5 shrink-0" />
              {ui.truncatedNote}
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className={`focus-ring flex min-h-[44px] min-w-0 flex-1 basis-[calc(50%-0.25rem)] items-center justify-center gap-2 rounded-xl border border-accent/40 bg-accent/[0.08] px-3 py-3 text-xs font-bold text-accent transition-colors hover:bg-accent/[0.14] ${urduClass} ${urdu ? 'text-sm' : ''}`}
            >
              <ShareIcon size={15} className="shrink-0" />
              {ui.share}
            </button>
            {canReport && (
              <button
                type="button"
                onClick={() => void handleReport()}
                className={`focus-ring flex min-h-[44px] min-w-0 flex-1 basis-[calc(50%-0.25rem)] items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-3 text-xs font-bold text-white transition-colors hover:border-accent/40 hover:bg-accent/[0.08] hover:text-accent ${urduClass} ${urdu ? 'text-sm' : ''}`}
              >
                <CopyIcon size={15} className="shrink-0" />
                {ui.reportButton}
              </button>
            )}
            <Suspense fallback={null}>
              <LazyAiExplain
                result={result}
                lang={lang}
                ui={ui}
                onExplanation={setAiExplanation}
              />
            </Suspense>
          </div>
          {canReport && (
            <span
              aria-live="polite"
              aria-atomic="true"
              className={`mt-1.5 block min-h-[16px] text-center text-[10px] font-semibold ${
                reportState === 'failed' ? 'text-dangerous' : 'text-safe'
              } ${urduClass}`}
            >
              {reportState === 'copied'
                ? ui.reportCopied
                : reportState === 'failed'
                  ? ui.reportCopyFailed
                  : ''}
            </span>
          )}

          <button
            type="button"
            onClick={handleToggleEvidence}
            aria-expanded={showEvidence}
            aria-controls="evidence-panel"
            className={`focus-ring mt-2.5 flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border border-white/12 bg-white/[0.035] px-3.5 py-3 text-start text-xs font-semibold text-white transition-colors hover:border-accent/40 hover:bg-accent/[0.06] ${urduClass}`}
          >
            <span className="flex flex-wrap items-center gap-2">
              <span className="mono text-[9px] uppercase tracking-[0.12em] text-accent">{ui.evidenceTag}</span>
              <span>{showEvidence ? ui.hideEvidence : ui.showEvidence}</span>
            </span>
            <ChevronDownIcon
              size={16}
              className={`shrink-0 text-muted transition-transform ${showEvidence ? 'rotate-180' : ''}`}
            />
          </button>
        </div>

        <div
          id="evidence-panel"
          aria-hidden={!showEvidence}
          className={`collapse-grid ${showEvidence ? 'is-open' : ''}`}
        >
          <div className="collapse-inner">
            {evidenceOpened && (
              <Suspense
                fallback={
                  <div className={`border-t border-white/[0.07] bg-[#05080F] p-4 text-xs text-muted ${urduClass}`}>
                    {ui.evidenceLoading}
                  </div>
                }
              >
                <LazyEvidencePanel
                  result={result}
                  lang={lang}
                  ui={ui}
                  aiExplanation={aiExplanation}
                />
              </Suspense>
            )}
          </div>
        </div>
      </section>

      {shareOpen && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
              <div className={`card p-4 text-xs text-mist ${urduClass}`}>{ui.sharePreparing}</div>
            </div>
          }
        >
          <LazyShareModal result={result} lang={lang} ui={ui} onClose={() => setShareOpen(false)} />
        </Suspense>
      )}
    </div>
  );
}
