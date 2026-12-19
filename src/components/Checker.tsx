import { Suspense, lazy, useState, type FormEvent, type KeyboardEvent, type RefObject } from 'react';
import type { AnalysisResult, Language } from '../lib/types';
import type { UiStrings } from '../lib/i18n';
import { localized } from '../lib/i18n';
import { MAX_INPUT_BYTES, MAX_INPUT_CHARS, countCharacters, utf8ByteLength } from '../lib/text';
import { SAMPLE_INPUTS, type SampleInput } from '../lib/samples';
import { AlertIcon, ClipboardIcon, CloseIcon, LockIcon, RadarIcon, SearchIcon } from './Icons';
import { LoadingSkeleton } from './LoadingSkeleton';

const LazyResultCard = lazy(() =>
  import('./ResultCard').then((module) => ({ default: module.ResultCard })),
);

export type CheckStatus = 'idle' | 'loading' | 'done' | 'error';

interface CheckerProps {
  text: string;
  setText: (value: string) => void;
  onSubmit: () => void;
  onSample: (sample: SampleInput) => void;
  onClear: () => void;
  onDemo: () => void;
  status: CheckStatus;
  error: string | null;
  result: AnalysisResult | null;
  sampleLabel: string | null;
  resultRef: RefObject<HTMLDivElement>;
  lang: Language;
  ui: UiStrings;
}

export function Checker({
  text,
  setText,
  onSubmit,
  onSample,
  onClear,
  onDemo,
  status,
  error,
  result,
  sampleLabel,
  resultRef,
  lang,
  ui,
}: CheckerProps) {
  const usedChars = countCharacters(text);
  const rawBytes = utf8ByteLength(text);
  const overChars = usedChars > MAX_INPUT_CHARS;
  const overBytes = rawBytes > MAX_INPUT_BYTES;
  const loading = status === 'loading';
  const empty = text.trim().length === 0;
  const urdu = lang === 'urdu';
  const urduClass = urdu ? 'font-urdu' : '';
  const shownError = overChars ? ui.tooLongError : error;
  const [pasteNotice, setPasteNotice] = useState<'idle' | 'denied' | 'empty'>('idle');

  const handlePaste = async () => {
    setPasteNotice('idle');
    try {
      if (typeof navigator === 'undefined' || !navigator.clipboard?.readText) {
        setPasteNotice('denied');
        return;
      }
      const clip = await navigator.clipboard.readText();
      if (!clip || !clip.trim()) {
        setPasteNotice('empty');
        return;
      }
      setText(clip);
    } catch {
      setPasteNotice('denied');
    }
  };

  const handleTextChange = (value: string) => {
    if (pasteNotice !== 'idle') setPasteNotice('idle');
    setText(value);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      if (!loading) onSubmit();
    }
  };

  const showResultPane = loading || Boolean(result);

  return (
    <section id="checker" className="scroll-mt-24" aria-labelledby="checker-heading">
      <div
        className={
          showResultPane
            ? 'grid gap-0 lg:grid-cols-[minmax(0,430px)_minmax(0,1fr)] lg:items-start lg:gap-6'
            : 'mx-auto max-w-2xl'
        }
      >
        <div className="card overflow-hidden">
        <form onSubmit={submit} className="p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <RadarIcon size={15} className="shrink-0 text-accent" />
                <h1
                  id="checker-heading"
                  className={`text-sm font-semibold leading-tight text-white ${urduClass} ${urdu ? 'text-base' : ''}`}
                >
                  {ui.checkerTitle}
                </h1>
              </div>
              <p
                id="input-help"
                className={`mt-1 text-[11px] leading-relaxed text-muted ${urduClass} ${urdu ? 'leading-loose' : ''}`}
              >
                {ui.checkerHelp}
              </p>
            </div>
            <span
              className={`shrink-0 rounded-full border border-white/10 bg-white/[0.03] px-2 py-1 font-mono text-[9px] uppercase tracking-[0.1em] text-mist ${urdu ? 'font-urdu text-[10px] tracking-normal' : ''}`}
            >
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
              onChange={(event) => handleTextChange(event.target.value)}
              onKeyDown={handleKeyDown}
              rows={4}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              dir="auto"
              lang={lang === 'urdu' ? 'ur' : lang === 'english' ? 'en' : 'ur-Latn'}
              aria-describedby="input-help input-count"
              aria-invalid={overChars || undefined}
              placeholder={ui.placeholder}
              className={`min-h-[140px] w-full resize-y rounded-xl border bg-ink px-3.5 py-3 pe-12 font-sans text-base leading-relaxed text-white outline-none transition-colors placeholder:text-muted focus:border-accent/70 focus:ring-1 focus:ring-accent/30 ${
                overChars ? 'border-dangerous/60' : 'border-white/10'
              }`}
            />
            {text.length > 0 && (
              <button
                type="button"
                onClick={onClear}
                aria-label={ui.clearInput}
                title={ui.clearInput}
                className="focus-ring absolute end-1.5 top-1.5 inline-flex h-11 w-11 items-center justify-center rounded-lg text-muted transition-colors hover:bg-white/[0.06] hover:text-white"
              >
                <CloseIcon size={16} />
              </button>
            )}
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
            <button
              type="button"
              onClick={() => void handlePaste()}
              className={`focus-ring inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 text-[11px] font-semibold text-mist transition-colors hover:border-accent/40 hover:text-accent ${urduClass}`}
            >
              <ClipboardIcon size={13} className="shrink-0" />
              {ui.pasteClipboard}
            </button>
            <span
              aria-live="polite"
              className={`text-[10px] leading-snug ${
                pasteNotice === 'denied' ? 'text-suspicious' : 'text-muted'
              } ${urduClass} ${urdu ? 'text-[11px] leading-loose' : ''}`}
            >
              {pasteNotice === 'denied'
                ? ui.pasteDenied
                : pasteNotice === 'empty'
                  ? ui.pasteEmpty
                  : ''}
            </span>
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p
                id="input-count"
                dir="ltr"
                className={`font-mono text-[11px] tabular ${overChars ? 'text-dangerous' : overBytes ? 'text-suspicious' : 'text-muted'}`}
              >
                {usedChars} / {MAX_INPUT_CHARS}
                {overBytes && !overChars && ` · ${ui.overLimitNote}`}
              </p>
              {sampleLabel && (
                <span
                  className={`rounded-full border border-accent/30 bg-accent/10 px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-accent ${urdu ? 'font-urdu text-[10px] tracking-normal' : ''}`}
                >
                  {ui.sampleBadge}
                </span>
              )}
            </div>
            <p className={`font-mono text-[9px] text-muted ${urdu ? 'font-urdu text-[10px]' : ''}`}>
              {ui.plainTextNote}
            </p>
          </div>

          <button
            type="submit"
            disabled={loading || empty}
            aria-label={ui.checkButton}
            className={`focus-ring mt-4 flex h-[52px] min-h-[52px] w-full items-center justify-center gap-2.5 rounded-xl bg-accent px-4 text-base font-bold tracking-wide text-ink shadow-[0_12px_35px_-16px_rgba(0,240,255,0.9)] transition-colors hover:bg-[#65f6ff] disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-accent ${urduClass}`}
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

          {shownError && (
            <div
              role="alert"
              className={`mt-3 flex items-start gap-2 rounded-xl border border-dangerous/40 bg-dangerous/10 px-3 py-2.5 text-xs leading-relaxed text-red-100 ${urduClass} ${urdu ? 'leading-loose' : ''}`}
            >
              <AlertIcon size={15} className="mt-0.5 shrink-0 text-dangerous" />
              <span>{shownError}</span>
            </div>
          )}

          <div className="no-scrollbar -mx-1 mt-3 flex h-10 items-center gap-2 overflow-x-auto overflow-y-hidden px-1">
            {SAMPLE_INPUTS.map((sample) => {
              const label = localized(sample.label, lang);
              return (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => onSample(sample)}
                  disabled={loading}
                  aria-label={`${ui.sampleBadge}: ${label}`}
                  title={localized(sample.hint, lang)}
                  className={`focus-ring inline-flex h-10 min-h-[40px] shrink-0 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3 transition-colors hover:border-accent/40 hover:bg-accent/[0.06] disabled:opacity-50 ${urduClass}`}
                >
                  <span
                    className={`font-mono text-[9px] uppercase tracking-[0.12em] text-accent ${urdu ? 'font-urdu text-[10px] tracking-normal' : ''}`}
                  >
                    {ui.sampleBadge}
                  </span>
                  <span className={`whitespace-nowrap text-xs font-medium text-white ${urdu ? 'leading-loose' : ''}`}>
                    {label}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onDemo}
            disabled={loading}
            aria-label={`${ui.showDemo} (${ui.simulatedBadge}). ${ui.demoHint}`}
            title={ui.demoHint}
            className={`focus-ring mt-2.5 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#A78BFA]/35 bg-[#A78BFA]/[0.07] px-3 py-2 text-xs font-semibold text-[#A78BFA] transition-colors hover:bg-[#A78BFA]/[0.13] disabled:opacity-50 ${urduClass}`}
          >
            <span>{ui.showDemo}</span>
            <span className="rounded-full border border-[#A78BFA]/40 bg-[#A78BFA]/10 px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-[0.12em]">
              {ui.simulatedBadge}
            </span>
          </button>

          <p className={`mt-3 flex items-start gap-2 text-[10px] leading-relaxed text-muted ${urduClass} ${urdu ? 'leading-loose' : ''}`}>
            <LockIcon size={12} className="mt-0.5 shrink-0 text-safe" />
            <span>{ui.privacyNote}</span>
          </p>
        </form>
        </div>

        {showResultPane && (
          <div className="min-w-0">
            {loading && <LoadingSkeleton lang={lang} ui={ui} />}
            {!loading && result && (
              <Suspense fallback={<LoadingSkeleton lang={lang} ui={ui} />}>
                <LazyResultCard
                  result={result}
                  sampleLabel={sampleLabel}
                  resultRef={resultRef}
                  lang={lang}
                  ui={ui}
                />
              </Suspense>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
