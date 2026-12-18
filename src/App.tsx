import { useEffect, useRef, useState } from 'react';
import { Header, type AppView } from './components/Header';
import { Footer } from './components/Footer';
import { Checker, type CheckStatus } from './components/Checker';
import { HistoryView } from './components/HistoryView';
import { AboutView } from './components/AboutView';
import { RadarIcon, ShieldIcon, TerminalIcon } from './components/Icons';
import { analyzeInput } from './lib/analyze';
import { LANGUAGE_META, getUi, localized, loadLanguage, saveLanguage } from './lib/i18n';
import { addHistoryEntry, clearHistory, loadHistory, type HistoryEntry } from './lib/history';
import type { AnalysisResult, Language } from './lib/types';
import { SAMPLE_INPUTS, type SampleInput } from './lib/samples';

export default function App() {
  const [lang, setLang] = useState<Language>(() => loadLanguage());
  const [view, setView] = useState<AppView>('check');
  const [text, setText] = useState('');
  const [status, setStatus] = useState<CheckStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [sampleId, setSampleId] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());
  const resultRef = useRef<HTMLDivElement>(null);

  const ui = getUi(lang);
  const meta = LANGUAGE_META[lang];
  const urdu = lang === 'urdu';
  const urduClass = urdu ? 'font-urdu' : '';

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

  const runCheck = async (rawInput: string, nextSampleId: string | null) => {
    if (!rawInput.trim()) {
      setError(ui.emptyError);
      setStatus('error');
      return;
    }
    setError(null);
    setStatus('loading');
    setSampleId(nextSampleId);
    try {
      const analysis = await analyzeInput(rawInput);
      setResult(analysis);
      setStatus('done');
      setHistory((previous) => addHistoryEntry(previous, analysis));
      window.setTimeout(() => {
        if (typeof window.matchMedia !== 'function') return;
        if (!window.matchMedia('(max-width: 639px)').matches) return;
        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        resultRef.current?.scrollIntoView?.({
          behavior: reduceMotion ? 'auto' : 'smooth',
          block: 'start',
        });
      }, 80);
    } catch {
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

  const handleTextChange = (value: string) => {
    setText(value);
    if (sampleId) setSampleId(null);
    if (error) setError(null);
  };

  const handleRecheck = (entry: HistoryEntry) => {
    setText(entry.text);
    setView('check');
    void runCheck(entry.text, null);
  };

  const handleClearHistory = () => {
    setHistory(clearHistory());
  };

  const activeSample = sampleId ? SAMPLE_INPUTS.find((sample) => sample.id === sampleId) ?? null : null;
  const sampleLabel = activeSample ? localized(activeSample.label, lang) : null;

  return (
    <div className="min-h-dvh pb-10" dir={meta.dir} lang={meta.htmlLang}>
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

      <main id="main-content" className="mx-auto max-w-6xl px-4 sm:px-6">
        {view === 'check' && (
          <>
            <section className="pb-5 pt-7 sm:pb-7 sm:pt-10" aria-labelledby="hero-heading">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`inline-flex items-center gap-1.5 rounded-full border border-accent/25 bg-accent/[0.06] px-2.5 py-1 font-mono text-[8px] uppercase tracking-[0.16em] text-accent ${urdu ? 'font-urdu text-[10px] tracking-normal' : ''}`}>
                  <RadarIcon size={11} />
                  {ui.heroKicker}
                </span>
                <span className={`inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 font-mono text-[8px] uppercase tracking-[0.14em] text-mist ${urdu ? 'font-urdu text-[10px] tracking-normal' : ''}`}>
                  <span className="h-1.5 w-1.5 rounded-full bg-safe" aria-hidden="true" />
                  {ui.browserFirst}
                </span>
              </div>

              <h1
                id="hero-heading"
                className={`mt-4 max-w-3xl font-bold tracking-[-0.03em] text-white ${
                  urdu
                    ? 'font-urdu text-[1.85rem] leading-[1.75] sm:text-[2.7rem]'
                    : 'text-[2rem] leading-[1.08] sm:text-5xl'
                }`}
              >
                {ui.heroTitleA} <span className="text-accent">{ui.heroTitleB}</span>
              </h1>
              <p className={`mt-3 max-w-2xl text-mist ${urdu ? 'urdu text-[15px]' : 'text-sm leading-relaxed sm:text-base'}`}>
                {ui.pitch}
              </p>

              <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2">
                <span className={`inline-flex items-center gap-1.5 text-[11px] text-muted ${urduClass} ${urdu ? 'text-xs' : ''}`}>
                  <RadarIcon size={13} className="text-accent" /> {ui.heroLiveDns}
                </span>
                <span className={`inline-flex items-center gap-1.5 text-[11px] text-muted ${urduClass} ${urdu ? 'text-xs' : ''}`}>
                  <TerminalIcon size={13} className="text-accent" /> {ui.heroRules}
                </span>
                <span className={`inline-flex items-center gap-1.5 text-[11px] text-muted ${urduClass} ${urdu ? 'text-xs' : ''}`}>
                  <ShieldIcon size={13} className="text-accent" /> {ui.heroNoAccount}
                </span>
              </div>
            </section>

            <Checker
              text={text}
              setText={handleTextChange}
              onSubmit={handleSubmit}
              onSample={handleSample}
              status={status}
              error={error}
              result={result}
              sampleLabel={sampleLabel}
              resultRef={resultRef}
              lang={lang}
              ui={ui}
            />

            <section className="mt-8 grid gap-3 sm:grid-cols-3" aria-label={ui.aboutHowTitle}>
              {ui.steps.map((item) => (
                <div key={item.step} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5">
                  <div className="mono text-[9px] uppercase tracking-[0.16em] text-accent">{item.step}</div>
                  <h3 className={`mt-1.5 text-sm font-semibold text-white ${urduClass} ${urdu ? 'text-base leading-loose' : ''}`}>
                    {item.title}
                  </h3>
                  <p className={`mt-1 text-xs leading-relaxed text-muted ${urduClass} ${urdu ? 'leading-loose' : ''}`}>
                    {item.body}
                  </p>
                </div>
              ))}
            </section>
          </>
        )}

        {view === 'history' && (
          <HistoryView
            entries={history}
            lang={lang}
            ui={ui}
            onRecheck={handleRecheck}
            onClear={handleClearHistory}
          />
        )}

        {view === 'about' && <AboutView lang={lang} ui={ui} />}
      </main>

      <Footer lang={lang} ui={ui} />
    </div>
  );
}
