import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Header, type AppView } from './components/Header';
import { Footer } from './components/Footer';
import { Checker, type CheckStatus } from './components/Checker';
import type { AnalyzeOptions } from './lib/analyze';
import { DEMO_INPUT, DEMO_OPTIONS } from './lib/demo';
import { LANGUAGE_META, getUi, loadLanguage, saveLanguage } from './lib/i18n';
import {
  addHistoryEntry,
  clearHistory,
  loadHistory,
  removeHistoryEntry,
  type HistoryEntry,
} from './lib/history';
import type { AnalysisResult, Language } from './lib/types';
import { MAX_INPUT_CHARS, countCharacters } from './lib/text';
import { SAMPLE_INPUTS, type SampleInput } from './lib/samples';
import { registerServiceWorker } from './lib/pwa';

const LazyHistoryView = lazy(() =>
  import('./components/HistoryView').then((module) => ({ default: module.HistoryView })),
);
const LazyAboutView = lazy(() =>
  import('./components/AboutView').then((module) => ({ default: module.AboutView })),
);

export default function App() {
  const [lang, setLang] = useState<Language>(() => loadLanguage());
  const [view, setView] = useState<AppView>('check');
  const [text, setText] = useState('');
  const [status, setStatus] = useState<CheckStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [sampleId, setSampleId] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());
  const [updateReady, setUpdateReady] = useState(false);
  const resultRef = useRef<HTMLDivElement>(null);
  const requestSeq = useRef(0);

  const ui = getUi(lang);
  const meta = LANGUAGE_META[lang];

  useEffect(() => {
    saveLanguage(lang);
    document.documentElement.lang = meta.htmlLang;
    document.documentElement.dir = meta.dir;
    // Switching LTR <-> RTL can leave the document horizontally scrolled.
    document.documentElement.scrollLeft = 0;
    document.body.scrollLeft = 0;
  }, [lang, meta.htmlLang, meta.dir]);

  useEffect(() => {
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [view]);

  useEffect(() => {
    let cleanup: (() => void) | undefined;
    let cancelled = false;
    let idleId: number | undefined;
    let timerId: number | undefined;

    const register = () => {
      if (cancelled) return;
      cleanup = registerServiceWorker(() => setUpdateReady(true));
    };
    const schedule = () => {
      if (cancelled) return;
      if (typeof window.requestIdleCallback === 'function') {
        idleId = window.requestIdleCallback(register, { timeout: 1500 });
      } else {
        timerId = window.setTimeout(register, 0);
      }
    };

    if (document.readyState === 'complete') {
      schedule();
    } else {
      window.addEventListener('load', schedule, { once: true });
    }

    return () => {
      cancelled = true;
      window.removeEventListener('load', schedule);
      if (idleId !== undefined) window.cancelIdleCallback?.(idleId);
      if (timerId !== undefined) window.clearTimeout(timerId);
      cleanup?.();
    };
  }, []);

  const runCheck = async (
    rawInput: string,
    nextSampleId: string | null,
    options?: AnalyzeOptions,
  ) => {
    if (!rawInput.trim()) {
      setError(ui.emptyError);
      setStatus('error');
      return;
    }
    if (countCharacters(rawInput) > MAX_INPUT_CHARS) {
      setError(ui.tooLongError);
      setStatus('error');
      return;
    }
    const seq = requestSeq.current + 1;
    requestSeq.current = seq;
    setError(null);
    setStatus('loading');
    setSampleId(nextSampleId);
    try {
      const { analyzeInput } = await import('./lib/analyze');
      const analysis = await analyzeInput(rawInput, options);
      if (seq !== requestSeq.current) return;
      setResult(analysis);
      setStatus('done');
      setHistory((previous) => addHistoryEntry(previous, analysis));
      const focusResult = (attempt = 0) => {
        window.setTimeout(() => {
          if (seq !== requestSeq.current) return;
          const node = resultRef.current;
          if (!node) {
            // The result card is lazy-loaded; wait briefly for its chunk.
            if (attempt < 25) focusResult(attempt + 1);
            return;
          }
          const reduceMotion =
            typeof window.matchMedia === 'function' &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          node.scrollIntoView?.({
            behavior: reduceMotion ? 'auto' : 'smooth',
            block: 'start',
          });
          node.focus?.({ preventScroll: true });
        }, 80);
      };
      focusResult();
    } catch {
      if (seq !== requestSeq.current) return;
      setStatus('error');
      setError(ui.genericError);
    }
  };

  const handleSubmit = () => {
    void runCheck(text, null);
  };

  const handleSample = (sample: SampleInput) => {
    setText(sample.input);
    setView('check');
    void runCheck(sample.input, sample.id);
  };

  const handleDemo = () => {
    setText(DEMO_INPUT);
    setSampleId(null);
    setView('check');
    void runCheck(DEMO_INPUT, null, DEMO_OPTIONS);
  };

  const handleClear = () => {
    requestSeq.current += 1;
    setText('');
    setSampleId(null);
    setError(null);
    setStatus('idle');
    setResult(null);
  };

  const handleTextChange = (value: string) => {
    setText(value);
    if (sampleId) setSampleId(null);
    if (error) setError(null);
  };

  const handleRecheck = (entry: HistoryEntry) => {
    setText(entry.text);
    setView('check');
    void runCheck(entry.text, null, entry.simulated ? DEMO_OPTIONS : undefined);
  };

  const handleClearHistory = () => {
    setHistory(clearHistory());
  };

  const handleRemoveHistory = (entry: HistoryEntry) => {
    setHistory((previous) => removeHistoryEntry(previous, entry.id, entry.createdAt));
  };

  const activeSample = sampleId ? SAMPLE_INPUTS.find((sample) => sample.id === sampleId) ?? null : null;
  const sampleLabel = activeSample ? localizedSample(activeSample, lang) : null;
  const showValueStrip =
    view === 'check' && !result && !error && status !== 'loading' && text.trim().length === 0;

  return (
    <div className="flex min-h-svh flex-col pb-2" dir={meta.dir} lang={meta.htmlLang}>
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>
      <Header
        lang={lang}
        onLanguageChange={setLang}
        view={view}
        onViewChange={setView}
        historyCount={history.length}
        ui={ui}
      />

      {showValueStrip && (
        <div className="mx-auto w-full max-w-2xl px-4 pt-3 sm:px-6 lg:px-8">
          <p
            className={`flex items-center justify-center rounded-xl border border-accent/15 bg-accent/[0.04] px-2.5 py-2 text-center text-[10px] font-medium leading-snug text-mist sm:text-[11px] ${
              lang === 'urdu' ? 'font-urdu text-[11px] leading-relaxed' : ''
            }`}
          >
            {ui.valueStrip}
          </p>
        </div>
      )}

      <main id="main-content" className="mx-auto w-full max-w-6xl flex-1 px-4 pb-8 pt-4 sm:px-6 sm:pt-6 lg:px-8">
        {view === 'check' && (
          <Checker
            text={text}
            setText={handleTextChange}
            onSubmit={handleSubmit}
            onSample={handleSample}
            onClear={handleClear}
            onDemo={handleDemo}
            status={status}
            error={error}
            result={result}
            sampleLabel={sampleLabel}
            resultRef={resultRef}
            lang={lang}
            ui={ui}
          />
        )}

        {view === 'history' && (
          <Suspense fallback={null}>
            <LazyHistoryView
              entries={history}
              lang={lang}
              ui={ui}
              onRecheck={handleRecheck}
              onRemove={handleRemoveHistory}
              onClear={handleClearHistory}
            />
          </Suspense>
        )}

        {view === 'about' && (
          <Suspense fallback={null}>
            <LazyAboutView lang={lang} ui={ui} />
          </Suspense>
        )}
      </main>

      <Footer lang={lang} ui={ui} />

      {updateReady && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-x-3 bottom-3 z-50 mx-auto flex max-w-[528px] items-center justify-between gap-3 rounded-2xl border border-accent/45 bg-card/95 px-3.5 py-3 shadow-[0_18px_50px_-18px_rgba(0,240,255,0.55)] backdrop-blur-md"
        >
          <span className={`text-xs font-semibold text-white ${lang === 'urdu' ? 'font-urdu text-sm leading-loose' : ''}`}>
            {ui.updateAvailable}
          </span>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className={`focus-ring inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl bg-accent px-3.5 text-xs font-bold text-ink transition-colors hover:bg-[#65f6ff] ${lang === 'urdu' ? 'font-urdu text-sm' : ''}`}
          >
            {ui.refresh}
          </button>
        </div>
      )}
    </div>
  );
}

function localizedSample(sample: SampleInput, lang: Language): string {
  if (lang === 'urdu') return sample.label.ur;
  if (lang === 'english') return sample.label.en;
  return sample.label.roman;
}
