import { useEffect, useRef, useState } from 'react';
import type { AnalysisResult, Language } from '../lib/types';
import type { UiStrings } from '../lib/i18n';
import { copyText } from '../lib/clipboard';
import { buildForwardText, buildShareText, createShareCardBlob } from '../lib/shareCard';
import {
  CheckIcon,
  CloseIcon,
  CopyIcon,
  DownloadIcon,
  ShareIcon,
} from './Icons';

interface ShareModalProps {
  result: AnalysisResult;
  lang: Language;
  ui: UiStrings;
  onClose: () => void;
}

function cardFileName(result: AnalysisResult): string {
  return `mhzaly-${result.verdict.toLowerCase()}-${result.score}.png`;
}

export function ShareModal({ result, lang, ui, onClose }: ShareModalProps) {
  const [blob, setBlob] = useState<Blob | null>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(true);
  const [status, setStatus] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const objectUrlRef = useRef<string | null>(null);

  // Generate the card whenever the result or language changes.
  useEffect(() => {
    let cancelled = false;
    setPreparing(true);
    setBlob(null);
    setObjectUrl(null);
    void createShareCardBlob(result, lang).then((nextBlob) => {
      if (cancelled) return;
      setBlob(nextBlob);
      if (nextBlob && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
        const url = URL.createObjectURL(nextBlob);
        objectUrlRef.current = url;
        setObjectUrl(url);
      }
      setPreparing(false);
    });
    return () => {
      cancelled = true;
      if (objectUrlRef.current) {
        try {
          URL.revokeObjectURL(objectUrlRef.current);
        } catch {
          // ignore
        }
        objectUrlRef.current = null;
      }
    };
  }, [result, lang]);

  // Focus the close button on open, close on Escape.
  useEffect(() => {
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const downloadCard = () => {
    if (objectUrl) {
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = cardFileName(result);
      anchor.rel = 'noopener';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      return true;
    }
    return false;
  };

  const handleDownload = () => {
    if (!downloadCard()) setStatus(ui.shareFailed);
  };

  const handleCopySummary = async () => {
    const ok = await copyText(buildShareText(result, lang));
    setStatus(ok ? ui.copied : ui.copyFailed);
  };

  const handleForward = async () => {
    const text = buildForwardText(result);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'MHZALY verdict', text });
        setStatus(null);
        return;
      } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') {
          setStatus(ui.shareCancelled);
          return;
        }
      }
    }
    const ok = await copyText(text);
    setStatus(ok ? ui.forwardCopied : ui.copyFailed);
  };

  /**
   * Native share only when the browser can share the PNG file itself
   * (navigator.share + navigator.canShare({ files })). Otherwise download
   * the PNG so the user can send it manually.
   */
  const handleShare = async () => {
    const summary = buildShareText(result, lang);
    const canNativeShare =
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function';
    if (!canNativeShare || !blob || typeof File === 'undefined') {
      if (downloadCard()) setStatus(ui.shareFallback);
      else setStatus(ui.shareFailed);
      return;
    }
    const file = new File([blob], cardFileName(result), { type: 'image/png' });
    if (!navigator.canShare({ files: [file] })) {
      if (downloadCard()) setStatus(ui.shareFallback);
      else setStatus(ui.shareFailed);
      return;
    }
    try {
      await navigator.share({
        title: 'MHZALY verdict',
        text: summary,
        files: [file],
      });
      setStatus(null);
    } catch (error) {
      const name = error instanceof Error ? error.name : '';
      if (name === 'AbortError') {
        setStatus(ui.shareCancelled);
        return;
      }
      if (downloadCard()) setStatus(ui.shareFallback);
      else setStatus(ui.shareFailed);
    }
  };

  const urduClass = lang === 'urdu' ? 'font-urdu' : '';
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-sm sm:items-center sm:p-6"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-modal-title"
        className="card animate-rise max-h-[92dvh] w-full max-w-lg overflow-y-auto thin-scroll p-4 sm:p-5"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="share-modal-title" className={`text-sm font-semibold text-white ${urduClass} ${lang === 'urdu' ? 'text-base' : ''}`}>
            {ui.shareTitle}
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label={ui.close}
            className="focus-ring inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-mist transition-colors hover:text-white"
          >
            <CloseIcon size={16} />
          </button>
        </div>

        <div className="mt-3 overflow-hidden rounded-xl border border-white/10 bg-ink">
          {preparing && (
            <div className="flex aspect-[4/5] w-full items-center justify-center p-6">
              <div className="w-full space-y-3 text-center">
                <div className="mx-auto h-10 w-40 rounded skeleton" />
                <div className="mx-auto h-3 w-52 max-w-full rounded skeleton" />
                <p className={`text-xs text-muted ${urduClass}`}>{ui.sharePreparing}</p>
              </div>
            </div>
          )}
          {!preparing && objectUrl && (
            <img
              src={objectUrl}
              alt={ui.shareCardAlt}
              width={1080}
              height={1350}
              className="mx-auto block max-h-[52dvh] w-auto max-w-full object-contain"
            />
          )}
          {!preparing && !objectUrl && (
            <div className="flex aspect-[4/5] w-full items-center justify-center p-6 text-center text-xs leading-relaxed text-muted">
              {ui.shareFailed}
            </div>
          )}
        </div>

        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => void handleShare()}
            disabled={preparing || !objectUrl}
            className={`focus-ring inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-accent px-3 py-3 text-xs font-bold text-ink transition-colors hover:bg-[#65f6ff] disabled:cursor-wait disabled:opacity-60 ${urduClass} ${lang === 'urdu' ? 'text-sm' : ''}`}
          >
            <ShareIcon size={15} />
            {ui.shareNative}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={preparing || !objectUrl}
            className={`focus-ring inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/[0.04] px-3 py-3 text-xs font-semibold text-white transition-colors hover:border-accent/40 hover:text-accent disabled:cursor-wait disabled:opacity-50 ${urduClass} ${lang === 'urdu' ? 'text-sm' : ''}`}
          >
            <DownloadIcon size={15} />
            {ui.downloadPng}
          </button>
        </div>

        <button
          type="button"
          onClick={() => void handleForward()}
          className={`focus-ring mt-2 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-accent/35 bg-accent/[0.07] px-3 py-2.5 text-[11px] font-bold text-accent transition-colors hover:bg-accent/[0.13] ${urduClass} ${lang === 'urdu' ? 'text-sm' : ''}`}
        >
          <ShareIcon size={13} />
          {ui.forwardFamily}
        </button>

        <button
          type="button"
          onClick={() => void handleCopySummary()}
          className={`focus-ring mt-2 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5 text-[11px] font-medium text-mist transition-colors hover:border-accent/30 hover:text-accent ${urduClass}`}
        >
          <CopyIcon size={13} />
          {ui.copySummary}
        </button>

        <p
          aria-live="polite"
          className={`mt-2 min-h-[1rem] text-center text-[11px] leading-relaxed ${status ? 'text-safe' : 'text-transparent'} ${urduClass}`}
        >
          {status ?? ''}
        </p>
        <p className={`mt-1 text-center text-[10px] leading-relaxed text-muted ${urduClass}`}>
          {ui.privacyNote}
        </p>
        <p className="mt-1 flex items-center justify-center gap-1 text-center text-[10px] text-muted">
          <CheckIcon size={11} className="text-safe" />
          {lang === 'urdu' ? 'لنکس کو غیر فعال (defang) کر کے دکھایا گیا ہے' : lang === 'english' ? 'Links are shown defanged so they cannot be clicked' : 'Links defang kar ke dikhaye gaye hain taake click na hon'}
        </p>
      </div>
    </div>
  );
}
