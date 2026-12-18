import { useEffect, useState } from 'react';
import type { AnalysisResult, Language } from '../lib/types';
import type { UiStrings } from '../lib/i18n';
import { buildAiExplainPayload } from '../lib/ai';
import {
  checkAiAvailable,
  hasAiConsent,
  rememberAiConsent,
  requestAiExplanation,
} from '../lib/aiClient';

interface AiExplainProps {
  result: AnalysisResult;
  lang: Language;
  ui: UiStrings;
  onExplanation: (text: string | null) => void;
}

function SparklesIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0"
    >
      <path d="m12 3 1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6L12 3Z" />
      <path d="m19 14 .8 2.2L22 17l-2.2.8L19 20l-.8-2.2L16 17l2.2-.8L19 14Z" />
    </svg>
  );
}

/** Lazy-loaded AI explanation control. Hidden unless the server enables a provider. */
export function AiExplain({ result, lang, ui, onExplanation }: AiExplainProps) {
  const [available, setAvailable] = useState<'checking' | 'yes' | 'no'>('checking');
  const [consentOpen, setConsentOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [explanation, setExplanation] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const urdu = lang === 'urdu';
  const urduClass = urdu ? 'font-urdu' : '';

  useEffect(() => {
    let active = true;
    void checkAiAvailable().then((enabled) => {
      if (active) setAvailable(enabled ? 'yes' : 'no');
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setConsentOpen(false);
    setLoading(false);
    setExplanation(null);
    setFailed(false);
    onExplanation(null);
  }, [result.id, onExplanation]);

  const run = async () => {
    setFailed(false);
    setExplanation(null);
    onExplanation(null);
    setLoading(true);
    const payload = buildAiExplainPayload(result);
    const response = await requestAiExplanation(payload);
    setLoading(false);
    if (response.ok) {
      setExplanation(response.explanation);
      onExplanation(response.explanation);
    } else {
      setFailed(true);
    }
  };

  const handleClick = () => {
    if (loading) return;
    if (!hasAiConsent()) {
      setConsentOpen(true);
      return;
    }
    setConsentOpen(false);
    void run();
  };

  const handleConsentConfirm = () => {
    rememberAiConsent();
    setConsentOpen(false);
    void run();
  };

  if (available !== 'yes') return null;

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        disabled={loading}
        aria-label={ui.aiExplain}
        aria-expanded={consentOpen}
        className={`focus-ring inline-flex min-h-[44px] min-w-0 flex-1 basis-[calc(50%-0.25rem)] items-center justify-center gap-2 rounded-xl border border-[#A78BFA]/40 bg-[#A78BFA]/[0.08] px-3 py-3 text-xs font-bold text-[#A78BFA] transition-colors hover:bg-[#A78BFA]/[0.14] disabled:cursor-not-allowed disabled:opacity-60 ${urduClass} ${urdu ? 'text-sm' : ''}`}
      >
        <SparklesIcon />
        {loading ? ui.aiGenerating : ui.aiExplain}
      </button>

      {consentOpen && !loading && (
        <div
          className={`basis-full rounded-xl border border-[#A78BFA]/35 bg-[#A78BFA]/[0.06] p-3 text-[11px] leading-relaxed text-mist ${urduClass}`}
        >
          <p>{ui.aiConsent}</p>
          <p dir="ltr" className="mt-1 text-[10px] leading-relaxed text-muted">
            {ui.aiConsentEnglish}
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleConsentConfirm}
              className={`focus-ring inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#A78BFA] px-3.5 text-xs font-bold text-ink transition-colors hover:bg-[#c4b5fd] ${urduClass}`}
            >
              {ui.aiConsentConfirm}
            </button>
            <button
              type="button"
              onClick={() => setConsentOpen(false)}
              className={`focus-ring inline-flex min-h-[44px] items-center justify-center rounded-xl border border-white/15 bg-white/[0.03] px-3.5 text-xs font-semibold text-white transition-colors hover:border-[#A78BFA]/40 ${urduClass}`}
            >
              {ui.cancel}
            </button>
          </div>
        </div>
      )}

      {failed && (
        <p
          role="alert"
          className={`basis-full rounded-xl border border-suspicious/35 bg-suspicious/[0.08] px-3 py-2.5 text-xs font-medium leading-relaxed text-suspicious ${urduClass}`}
        >
          {ui.aiFailure}
        </p>
      )}

      {explanation && (
        <div
          className="basis-full rounded-xl border border-[#A78BFA]/30 bg-[#A78BFA]/[0.05] p-3.5"
          dir={urdu ? 'rtl' : 'ltr'}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="mono inline-flex rounded-full border border-[#A78BFA]/45 bg-[#A78BFA]/15 px-2 py-0.5 text-[8px] font-semibold uppercase tracking-[0.12em] text-[#A78BFA]">
              {ui.aiPill}
            </span>
          </div>
          <p
            className={`mt-2 whitespace-pre-line text-xs leading-relaxed text-white/95 ${urduClass}`}
            dir={urdu ? 'rtl' : 'ltr'}
          >
            {explanation}
          </p>
          <p className={`mt-2 text-[10px] leading-relaxed text-muted ${urduClass}`}>
            {ui.aiNote}
          </p>
        </div>
      )}
    </>
  );
}

export default AiExplain;
