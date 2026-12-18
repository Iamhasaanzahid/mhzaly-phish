import { useEffect, useState, type CSSProperties, type RefObject } from 'react';
import type { AnalysisResult } from '../lib/types';
import { VERDICT_META } from '../lib/copy';
import { AlertIcon, ChevronDownIcon, ShieldIcon } from './Icons';
import { EvidencePanel } from './EvidencePanel';

interface ResultCardProps {
  result: AnalysisResult;
  sampleLabel: string | null;
  resultRef: RefObject<HTMLDivElement>;
}

function reasonCountLabel(count: number): string {
  return `${count} reason${count === 1 ? '' : 's'}`;
}

export function ResultCard({ result, sampleLabel, resultRef }: ResultCardProps) {
  const [showEvidence, setShowEvidence] = useState(false);
  const meta = VERDICT_META[result.verdict];
  const style = {
    '--verdict-color': meta.color,
    borderColor: meta.border,
  } as CSSProperties;

  useEffect(() => {
    setShowEvidence(false);
  }, [result.id]);

  const verdictText = meta.label;
  return (
    <div ref={resultRef} className="mt-6 scroll-mt-24 animate-rise">
      <section
        className="card verdict-glow overflow-hidden"
        style={style}
        aria-labelledby="verdict-heading"
        aria-label={`Verdict: ${verdictText}. Risk score ${result.score} out of 100.`}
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
                <span className="mono text-[9px] uppercase tracking-[0.16em] text-muted">
                  Verdict · {result.inputKind}
                </span>
                {sampleLabel && (
                  <span className="mono rounded-full border border-accent/30 bg-accent/[0.08] px-2 py-0.5 text-[8px] uppercase tracking-[0.1em] text-accent">
                    Sample input
                  </span>
                )}
                {result.simulated && (
                  <span className="mono rounded-full border border-suspicious/40 bg-suspicious/10 px-2 py-0.5 text-[8px] uppercase tracking-[0.1em] text-suspicious">
                    Simulated
                  </span>
                )}
              </div>
              <h2
                id="verdict-heading"
                className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl"
                style={{ color: meta.color }}
              >
                {verdictText}
              </h2>
              <p className="mt-1.5 text-base font-medium leading-snug text-white">
                {result.headline.roman}
              </p>
              <p className="mt-0.5 text-sm leading-snug text-mist">{result.headline.en}</p>
            </div>
            <div className="shrink-0 text-right">
              <div className="mono text-4xl font-bold leading-none tabular text-white sm:text-5xl">
                {result.score}
              </div>
              <div className="mono mt-1 text-[9px] uppercase tracking-[0.12em] text-muted">/ 100 risk</div>
            </div>
          </div>

          <div
            className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/[0.07]"
            role="img"
            aria-label={`Risk score ${result.score} out of 100`}
          >
            <div
              className="h-full rounded-full transition-[width] duration-500"
              style={{ width: `${Math.max(result.score, 2)}%`, backgroundColor: meta.color }}
            />
          </div>

          <div className="mt-5 flex items-center justify-between gap-2">
            <h3 className="font-mono text-[9px] uppercase tracking-[0.16em] text-muted">
              Kyun? · {reasonCountLabel(result.reasons.length)}
            </h3>
            <span className="mono text-[9px] text-muted">
              {result.scoringFindings.length} scoring finding
              {result.scoringFindings.length === 1 ? '' : 's'}
            </span>
          </div>

          <ol className="mt-2.5 space-y-2.5">
            {result.reasons.map((reason, index) => (
              <li
                key={`${reason.findingId}-${index}`}
                className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-3.5"
              >
                <div className="flex gap-3">
                  <span className="mono mt-0.5 shrink-0 text-[10px] tabular text-accent">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium leading-relaxed text-white/90">
                      {reason.text.roman}
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-mist">{reason.text.en}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[9px] uppercase tracking-[0.08em]">
                      <span className="rounded border border-accent/20 bg-accent/[0.06] px-1.5 py-0.5 text-accent">
                        {reason.ruleId}
                      </span>
                      <span className="text-mist">+{reason.points} pts</span>
                      <span className="text-muted">→ {reason.findingId}</span>
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ol>

          <div className="mt-4 rounded-xl border border-accent/20 bg-accent/[0.045] p-3.5">
            <div className="flex items-center gap-2">
              <ShieldIcon size={16} className="shrink-0 text-accent" />
              <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-accent">
                Kya karein
              </h3>
            </div>
            <p className="mt-2 text-sm font-medium leading-relaxed text-white/90">
              {result.advice.roman}
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-mist">{result.advice.en}</p>
          </div>

          {result.truncated && (
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-suspicious/25 bg-suspicious/[0.07] px-3 py-2 text-[11px] leading-relaxed text-suspicious">
              <AlertIcon size={14} className="mt-0.5 shrink-0" />
              Input 8 KB se bara tha. Sirf pehle 8 KB ka analysis hua hai.
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowEvidence((value) => !value)}
            aria-expanded={showEvidence}
            aria-controls="evidence-panel"
            className="focus-ring mt-4 flex w-full items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.035] px-3.5 py-3 text-left text-xs font-semibold text-white transition-colors hover:border-accent/40 hover:bg-accent/[0.06]"
          >
            <span className="flex items-center gap-2">
              <span className="mono text-[9px] uppercase tracking-[0.12em] text-accent">Evidence</span>
              <span>{showEvidence ? 'Hide evidence' : 'Show evidence'}</span>
            </span>
            <ChevronDownIcon
              size={16}
              className={`shrink-0 text-muted transition-transform ${showEvidence ? 'rotate-180' : ''}`}
            />
          </button>
        </div>

        <div id="evidence-panel">{showEvidence && <EvidencePanel result={result} />}</div>
      </section>
    </div>
  );
}
