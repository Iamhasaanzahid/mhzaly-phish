import { useCallback, useRef, useState } from 'react';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { Checker, type CheckStatus } from './components/Checker';
import { analyzeInput } from './lib/analyze';
import { PITCH } from './lib/copy';
import type { AnalysisResult } from './lib/types';
import type { SampleInput } from './lib/samples';
import { AlertIcon, RadarIcon, ShieldIcon, TerminalIcon } from './components/Icons';

export default function App() {
  const [text, setText] = useState('');
  const [status, setStatus] = useState<CheckStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [sampleLabel, setSampleLabel] = useState<string | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  const runCheck = useCallback(async (rawInput: string, label: string | null) => {
    if (!rawInput.trim()) {
      setError('Pehle kuch paste karein — SMS, link, domain ya log.');
      setStatus('error');
      return;
    }
    setError(null);
    setStatus('loading');
    setSampleLabel(label);
    try {
      const analysis = await analyzeInput(rawInput);
      setText(rawInput);
      setResult(analysis);
      setStatus('done');
      window.setTimeout(() => {
        if (window.matchMedia('(max-width: 639px)').matches) {
          const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          resultRef.current?.scrollIntoView({
            behavior: reduceMotion ? 'auto' : 'smooth',
            block: 'start',
          });
        }
      }, 80);
    } catch {
      setStatus('error');
      setError(
        'Analysis mukammal nahi ho saka. Aap ka text kisi server par save nahi hua. Dobara koshish karein.',
      );
    }
  }, []);

  const onSubmit = useCallback(() => {
    void runCheck(text, null);
  }, [runCheck, text]);

  const onSample = useCallback(
    (sample: SampleInput) => {
      setText(sample.input);
      void runCheck(sample.input, sample.label);
    },
    [runCheck],
  );

  const handleTextChange = useCallback((value: string) => {
    setText(value);
    setSampleLabel(null);
    if (error) setError(null);
  }, [error]);

  return (
    <div className="min-h-dvh pb-10">
      <a href="#checker" className="skip-link">
        Skip to checker
      </a>
      <Header />

      <main className="mx-auto max-w-6xl px-4 sm:px-6">
        <section className="pb-5 pt-7 sm:pb-7 sm:pt-10" aria-labelledby="hero-heading">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/25 bg-accent/[0.06] px-2.5 py-1 font-mono text-[8px] uppercase tracking-[0.16em] text-accent">
              <RadarIcon size={11} />
              Pakistan ka phishing checker
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 font-mono text-[8px] uppercase tracking-[0.14em] text-mist">
              <span className="h-1.5 w-1.5 rounded-full bg-safe" aria-hidden="true" />
              Browser-first
            </span>
          </div>

          <h1
            id="hero-heading"
            className="mt-4 max-w-3xl text-[2rem] font-bold leading-[1.08] tracking-[-0.03em] text-white sm:text-5xl"
          >
            Trap hai ya <span className="text-accent">safe</span>?
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-mist sm:text-base">{PITCH}</p>

          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] text-muted">
              <RadarIcon size={13} className="text-accent" /> Live DNS signal
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px] text-muted">
              <TerminalIcon size={13} className="text-accent" /> Deterministic rules
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px] text-muted">
              <ShieldIcon size={13} className="text-accent" /> No account needed
            </span>
          </div>
        </section>

        <Checker
          text={text}
          setText={handleTextChange}
          onSubmit={onSubmit}
          onSample={onSample}
          status={status}
          error={error}
          result={result}
          sampleLabel={sampleLabel}
          resultRef={resultRef}
        />

        {status === 'error' && !error && (
          <div className="mt-4 flex items-center gap-2 text-xs text-muted">
            <AlertIcon size={14} /> Something went wrong.
          </div>
        )}

        <section className="mt-8 grid gap-3 sm:grid-cols-3" aria-label="How MHZALY works">
          {[
            {
              step: '01',
              title: 'Paste the message',
              body: 'SMS, WhatsApp, a link, a domain or a log. Nothing is uploaded as a file.',
            },
            {
              step: '02',
              title: 'Rules + live DNS',
              body: 'Deterministic phishing rules run locally; only the domain names go to public DNS.',
            },
            {
              step: '03',
              title: 'See the why',
              body: 'A plain verdict, 2-3 reasons and exact evidence for every point. No black box.',
            },
          ].map((item) => (
            <div key={item.step} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5">
              <div className="mono text-[9px] uppercase tracking-[0.16em] text-accent">{item.step}</div>
              <h3 className="mt-1.5 text-sm font-semibold text-white">{item.title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-muted">{item.body}</p>
            </div>
          ))}
        </section>
      </main>

      <Footer />
    </div>
  );
}
