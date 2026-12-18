import { useEffect, useState, type CSSProperties, type RefObject } from 'react';
import type { AnalysisResult, Language } from '../lib/types';
import type { UiStrings } from '../lib/i18n';
import { localized, secondaryLocalized } from '../lib/i18n';
import { VERDICT_META } from '../lib/copy';
import { AlertIcon, ChevronDownIcon, ShareIcon, ShieldIcon } from './Icons';
import { EvidencePanel } from './EvidencePanel';
import { ShareModal } from './ShareModal';

interface ResultCardProps {
  result: AnalysisResult;
  sampleLabel: string | null;
  resultRef: RefObject<HTMLDivElement>;
  lang: Language;
  ui: UiStrings;
}

export function ResultCard({ result, sampleLabel, resultRef, lang, ui }: ResultCardProps) {
  const [showEvidence, setShowEvidence] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const meta = VERDICT_META[result.verdict];
  const urdu = lang === 'urdu';
  const urduClass = urdu ? 'font-urdu' : '';
  const style = {
    '--verdict-color': meta.color,
    borderColor: meta.border,
  } as CSSProperties;

  useEffect(() => {
    setShowEvidence(false);
    setShareOpen(false);
  }, [result.id]);

  const primaryHeadline = localized(result.headline, lang);
  const secondaryHeadline = secondaryLocalized(result.headline, lang);
  const primaryAdvice = localized(result.advice, lang);
  const secondaryAdvice = secondaryLocalized(result.advice, lang);

  return (
    <div ref={resultRef} className="mt-6 scroll-mt-28 animate-rise">
      <section
        className="card verdict-glow overflow-hidden"
        style={style}
        aria-label={ui.verdictAria(result.verdict, result.score)}
      >
        <div className="h-1 w-full" style={{ backgroundColor: meta.color }} aria-hidden="true" />
        <div className="p-4 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: meta.color }}
                  aria-hidden="true"
                />
                <span className={`mono text-[9px] uppercase tracking-[0.16em] text-muted ${urdu ? 'font-urdu text-[11px] tracking-normal' : ''}`}>
                  {ui.verdictWord} · {result.inputKind}
                </span>
                {sampleLabel && (
                  <span className={`mono rounded-full border border-accent/30 bg-accent/[0.08] px-2 py-0.5 text-[8px] uppercase tracking-[0.1em] text-accent ${urdu ? 'font-urdu text-[10px] tracking-normal' : ''}`}>
                    {ui.sampleInputBadge}
                  </span>
                )}
                {result.simulated && (
                  <span className={`mono rounded-full border border-suspicious/40 bg-suspicious/10 px-2 py-0.5 text-[8px] uppercase tracking-[0.1em] text-suspicious ${urdu ? 'font-urdu text-[10px] tracking-normal' : ''}`}>
                    {ui.simulatedBadge}
                  </span>
                )}
              </div>
              <h2
                className={`mt-2 font-bold tracking-tight ${urdu ? 'font-urdu text-4xl leading-[1.6] sm:text-5xl' : 'text-3xl sm:text-4xl'}`}
                style={{ color: meta.color }}
              >
                {result.verdict}
              </h2>
              <p
                className={`mt-1.5 font-medium text-white ${
                  urdu ? 'urdu text-xl' : 'text-base leading-snug'
                }`}
              >
                {primaryHeadline}
              </p>
              <p
                dir={lang === 'english' ? undefined : 'ltr'}
                className={`mt-0.5 text-sm leading-snug text-mist ${
                  urdu ? 'text-left' : lang === 'english' && secondaryHeadline.lang === 'roman' ? 'italic' : ''
                }`}
              >
                {secondaryHeadline.text}
              </p>
            </div>
            <div className="shrink-0 text-end">
              <div className="mono text-4xl font-bold leading-none tabular text-white sm:text-5xl">
                {result.score}
              </div>
              <div className={`mono mt-1 text-[9px] uppercase tracking-[0.12em] text-muted ${urdu ? 'font-urdu text-[10px] tracking-normal' : ''}`}>
                {ui.riskUnit}
              </div>
            </div>
          </div>

          <div
            className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/[0.07]"
            role="img"
            aria-label={ui.riskAria(result.score)}
          >
            <div
              className="h-full rounded-full transition-[width] duration-500"
              style={{ width: `${Math.max(result.score, 2)}%`, backgroundColor: meta.color }}
            />
          </div>

          <div className="mt-5 flex items-center justify-between gap-2">
            <h3 className={`font-mono text-[9px] uppercase tracking-[0.16em] text-muted ${urdu ? 'font-urdu text-[11px] tracking-normal' : ''}`}>
              {ui.why} · {ui.reasonsOne(result.reasons.length)}
            </h3>
            <span className={`mono text-[9px] text-muted ${urdu ? 'font-urdu text-[10px]' : ''}`}>
              {ui.scoringOne(result.scoringFindings.length)}
            </span>
          </div>

          <ol className="mt-2.5 space-y-2.5">
            {result.reasons.map((reason, index) => {
              const primary = localized(reason.text, lang);
              const secondary = secondaryLocalized(reason.text, lang);
              return (
                <li
                  key={`${reason.findingId}-${index}`}
                  className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-3.5"
                >
                  <div className="flex gap-3">
                    <span className="mono mt-0.5 shrink-0 text-[10px] tabular text-accent">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p
                        className={
                          lang === 'urdu'
                            ? 'urdu text-[15px] font-semibold text-white'
                            : 'text-sm font-medium leading-relaxed text-white/90'
                        }
                      >
                        {primary}
                      </p>
                      <p
                        dir={lang === 'english' && secondary.lang === 'roman' ? undefined : 'ltr'}
                        className={`mt-1.5 text-xs leading-relaxed text-mist ${
                          lang === 'urdu' ? 'text-left' : ''
                        } ${lang === 'english' && secondary.lang === 'roman' ? 'italic' : ''}`}
                      >
                        {secondary.text}
                      </p>
                      <div
                        dir="ltr"
                        className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[9px] uppercase tracking-[0.08em]"
                      >
                        <span className="rounded border border-accent/20 bg-accent/[0.06] px-1.5 py-0.5 text-accent">
                          {reason.ruleId}
                        </span>
                        <span className="text-mist">+{reason.points} pts</span>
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
            <p className={urdu ? 'urdu mt-2 text-[15px] font-medium text-white/95' : 'mt-2 text-sm font-medium leading-relaxed text-white/90'}>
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

          <button
            type="button"
            onClick={() => setShareOpen(true)}
            className={`focus-ring mt-4 flex w-full items-center justify-center gap-2.5 rounded-xl border border-accent/40 bg-accent/[0.08] px-3.5 py-3 text-xs font-bold text-accent transition-colors hover:bg-accent/[0.14] ${urduClass} ${urdu ? 'text-sm' : ''}`}
          >
            <ShareIcon size={15} />
            {ui.share}
          </button>

          <button
            type="button"
            onClick={() => setShowEvidence((value) => !value)}
            aria-expanded={showEvidence}
            aria-controls="evidence-panel"
            className={`focus-ring mt-2.5 flex w-full items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.035] px-3.5 py-3 text-start text-xs font-semibold text-white transition-colors hover:border-accent/40 hover:bg-accent/[0.06] ${urduClass}`}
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

        <div id="evidence-panel">
          {showEvidence && <EvidencePanel result={result} lang={lang} ui={ui} />}
        </div>
      </section>

      {shareOpen && (
        <ShareModal result={result} lang={lang} ui={ui} onClose={() => setShareOpen(false)} />
      )}
    </div>
  );
}
