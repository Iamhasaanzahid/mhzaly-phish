import type { FormEvent } from 'react';
import type { AnalysisResult, Language } from '../lib/types';
import type { UiStrings } from '../lib/i18n';
import { localized } from '../lib/i18n';
import { MAX_INPUT_BYTES, utf8ByteLength } from '../lib/text';
import { SAMPLE_INPUTS, type SampleInput } from '../lib/samples';
import { AlertIcon, LinkIcon, LockIcon, RadarIcon, SearchIcon } from './Icons';
import { ResultCard } from './ResultCard';
import { LoadingSkeleton } from './LoadingSkeleton';

export type CheckStatus = 'idle' | 'loading' | 'done' | 'error';

interface CheckerProps {
  text: string;
  setText: (value: string) => void;
  onSubmit: () => void;
  onSample: (sample: SampleInput) => void;
  status: CheckStatus;
  error: string | null;
  result: AnalysisResult | null;
  sampleLabel: string | null;
  resultRef: React.RefObject<HTMLDivElement>;
  lang: Language;
  ui: UiStrings;
}

export function Checker({
  text,
  setText,
  onSubmit,
  onSample,
  status,
  error,
  result,
  sampleLabel,
  resultRef,
  lang,
  ui,
}: CheckerProps) {
  const rawBytes = utf8ByteLength(text);
  const overLimit = rawBytes > MAX_INPUT_BYTES;
  const loading = status === 'loading';
  const urdu = lang === 'urdu';
  const urduClass = urdu ? 'font-urdu' : '';

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit();
  };

  return (
    <section id="checker" className="scroll-mt-28" aria-labelledby="checker-heading">
      <div className="card relative overflow-hidden">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/60 to-transparent" />
        <form onSubmit={submit} className="p-4 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <RadarIcon size={16} className="shrink-0 text-accent" />
                <h2
                  id="checker-heading"
                  className={`text-sm font-semibold text-white ${urduClass} ${urdu ? 'text-base' : ''}`}
                >
                  {ui.checkerTitle}
                </h2>
              </div>
              <p
                id="input-help"
                className={`mt-1 text-xs leading-relaxed text-muted ${urduClass} ${urdu ? 'leading-loose' : ''}`}
              >
                {ui.checkerHelp}
              </p>
            </div>
            <span className={`shrink-0 rounded-full border border-white/10 bg-white/[0.03] px-2 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-mist ${urdu ? 'font-urdu text-[10px] tracking-normal' : ''}`}>
              {loading ? ui.checkingBadge : ui.maxBadge}
            </span>
          </div>

          <label htmlFor="suspicious-input" className="sr-only">
            {ui.textareaLabel}
          </label>
          <div className="relative mt-3">
            <textarea
              id="suspicious-input"
              value={text}
              onChange={(event) => setText(event.target.value)}
              rows={5}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              dir="auto"
              lang={lang === 'urdu' ? 'ur' : lang === 'english' ? 'en' : 'ur-Latn'}
              aria-describedby="input-help input-privacy input-count"
              placeholder={ui.placeholder}
              className="min-h-[124px] w-full resize-y rounded-xl border border-white/10 bg-ink/80 px-3.5 py-3 font-sans text-[15px] leading-relaxed text-white outline-none transition-colors placeholder:text-muted/70 focus:border-accent/70 focus:ring-1 focus:ring-accent/30 sm:min-h-[140px]"
            />
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {sampleLabel && (
                <span className={`rounded-full border border-accent/30 bg-accent/10 px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-accent ${urdu ? 'font-urdu text-[10px] tracking-normal' : ''}`}>
                  {ui.sampleBadge}
                </span>
              )}
              <p
                id="input-count"
                className={`font-mono text-[10px] tabular ${overLimit ? 'text-suspicious' : 'text-muted'}`}
              >
                {rawBytes.toLocaleString('en-PK')} / {MAX_INPUT_BYTES.toLocaleString('en-PK')} {ui.bytesLabel}
                {overLimit && ` · ${ui.overLimitNote}`}
              </p>
            </div>
            <p className="font-mono text-[10px] text-muted">{ui.plainTextNote}</p>
          </div>

          <button
            type="submit"
            disabled={loading}
            className={`focus-ring mt-4 flex w-full items-center justify-center gap-2.5 rounded-xl bg-accent px-4 py-3.5 text-sm font-bold tracking-wide text-ink shadow-[0_12px_35px_-16px_rgba(0,240,255,0.9)] transition-colors hover:bg-[#65f6ff] disabled:cursor-wait disabled:opacity-70 ${urduClass} ${urdu ? 'text-base' : ''}`}
          >
            {loading ? (
              <>
                <span
                  className="h-4 w-4 animate-spin rounded-full border-2 border-ink/30 border-t-ink"
                  aria-hidden="true"
                />
                {ui.checkingButton}
              </>
            ) : (
              <>
                <SearchIcon size={18} />
                {ui.checkButton}
              </>
            )}
          </button>

          {error && (
            <div
              role="alert"
              className={`mt-3 flex items-start gap-2 rounded-xl border border-dangerous/30 bg-dangerous/10 px-3 py-2.5 text-xs leading-relaxed text-red-100 ${urduClass} ${urdu ? 'leading-loose' : ''}`}
            >
              <AlertIcon size={15} className="mt-0.5 shrink-0 text-dangerous" />
              <span>{error}</span>
            </div>
          )}

          <div className="mt-4">
            <div className={`flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.14em] text-muted ${urduClass} ${urdu ? 'text-[11px] tracking-normal' : ''}`}>
              <span className="h-px flex-1 bg-white/10" />
              {ui.samplesLabel}
              <span className="h-px flex-1 bg-white/10" />
            </div>
            <div className="no-scrollbar -mx-4 mt-2.5 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
              {SAMPLE_INPUTS.map((sample, index) => {
                const label = localized(sample.label, lang);
                const hint = localized(sample.hint, lang);
                return (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => onSample(sample)}
                    disabled={loading}
                    aria-label={`${ui.sampleBadge} ${index + 1}: ${label}. ${hint}.`}
                    className={`focus-ring group flex min-w-[164px] shrink-0 items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.025] px-3 py-2.5 text-start transition-colors hover:border-accent/40 hover:bg-accent/[0.06] disabled:opacity-50 sm:min-w-0 ${urduClass}`}
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-ink text-accent">
                      <LinkIcon size={14} />
                    </span>
                    <span className="min-w-0">
                      <span className={`block font-mono text-[8px] uppercase tracking-[0.14em] text-accent ${urdu ? 'font-urdu text-[10px] tracking-normal' : ''}`}>
                        {ui.sampleBadge}
                      </span>
                      <span className={`mt-0.5 block truncate text-xs font-medium text-white ${urdu ? 'text-sm' : ''}`}>
                        {label}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div
            id="input-privacy"
            className="mt-4 flex items-start gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5"
          >
            <LockIcon size={14} className="mt-0.5 shrink-0 text-safe" />
            <p className={`text-[11px] leading-relaxed text-mist ${urduClass} ${urdu ? 'leading-loose' : ''}`}>
              {ui.privacyNote}
            </p>
          </div>
        </form>
      </div>

      {loading && <LoadingSkeleton lang={lang} ui={ui} />}
      {!loading && result && (
        <ResultCard
          result={result}
          sampleLabel={sampleLabel}
          resultRef={resultRef}
          lang={lang}
          ui={ui}
        />
      )}
    </section>
  );
}
