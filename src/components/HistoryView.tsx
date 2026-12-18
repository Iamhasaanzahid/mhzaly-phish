import { useState } from 'react';
import type { HistoryEntry } from '../lib/history';
import type { Language } from '../lib/types';
import type { UiStrings } from '../lib/i18n';
import { VERDICT_META } from '../lib/copy';
import { HistoryIcon, RefreshIcon, TrashIcon } from './Icons';

interface HistoryViewProps {
  entries: HistoryEntry[];
  lang: Language;
  ui: UiStrings;
  onRecheck: (entry: HistoryEntry) => void;
  onRemove: (entry: HistoryEntry) => void;
  onClear: () => void;
}

function formatWhen(iso: string, lang: Language): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return date.toLocaleString(lang === 'urdu' ? 'ur-PK' : 'en-PK', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return date.toISOString().slice(0, 16).replace('T', ' ');
  }
}

export function HistoryView({ entries, lang, ui, onRecheck, onRemove, onClear }: HistoryViewProps) {
  const [confirming, setConfirming] = useState(false);
  const urdu = lang === 'urdu';
  const urduClass = urdu ? 'font-urdu' : '';

  return (
    <section aria-labelledby="history-heading" className="mt-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <HistoryIcon size={16} className="text-accent" />
            <h1
              id="history-heading"
              className={`text-xl font-bold tracking-tight text-white sm:text-2xl ${urduClass} ${urdu ? 'leading-loose' : ''}`}
            >
              {ui.historyTitle}
            </h1>
          </div>
          <p className={`mt-1.5 max-w-xl text-xs leading-relaxed text-muted ${urduClass} ${urdu ? 'leading-loose' : ''}`}>
            {ui.historyNote}
          </p>
        </div>
        {entries.length > 0 && !confirming && (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className={`focus-ring inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-dangerous/30 bg-dangerous/[0.07] px-3 py-2 text-[11px] font-semibold text-red-200 transition-colors hover:bg-dangerous/[0.14] ${urduClass}`}
          >
            <TrashIcon size={13} />
            {ui.clearHistory}
          </button>
        )}
      </div>

      {confirming && (
        <div
          role="alertdialog"
          aria-labelledby="clear-history-question"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dangerous/30 bg-dangerous/[0.08] px-3.5 py-3"
        >
          <p id="clear-history-question" className={`text-xs font-semibold text-red-100 ${urduClass}`}>
            {ui.confirmClear}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setConfirming(false);
                onClear();
              }}
              className={`focus-ring inline-flex min-h-[44px] items-center rounded-lg bg-dangerous px-3.5 py-2 text-[11px] font-bold text-white transition-opacity hover:opacity-90 ${urduClass}`}
            >
              {ui.confirmYes}
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className={`focus-ring inline-flex min-h-[44px] items-center rounded-lg border border-white/15 bg-white/[0.04] px-3.5 py-2 text-[11px] font-semibold text-mist hover:text-white ${urduClass}`}
            >
              {ui.cancel}
            </button>
          </div>
        </div>
      )}

      {entries.length === 0 ? (
        <div className="card mt-5 p-5 text-center sm:p-8">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] text-accent">
            <HistoryIcon size={20} />
          </div>
          <p className={`mx-auto mt-3 max-w-sm text-sm leading-relaxed text-mist ${urduClass} ${urdu ? 'leading-loose' : ''}`}>
            {ui.historyEmpty}
          </p>
        </div>
      ) : (
        <ul className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {entries.map((entry) => {
            const meta = VERDICT_META[entry.verdict];
            return (
              <li
                key={`${entry.id}-${entry.createdAt}`}
                className="flex items-stretch rounded-2xl border border-white/[0.07] bg-card transition-colors hover:border-accent/35"
              >
                <button
                  type="button"
                  onClick={() => onRecheck(entry)}
                  className="focus-ring group flex min-w-0 flex-1 items-start gap-3 rounded-2xl p-3.5 text-start transition-colors hover:bg-white/[0.03] sm:p-4"
                >
                  <span
                    className="flex h-12 w-14 shrink-0 flex-col items-center justify-center rounded-xl border text-center"
                    style={{ borderColor: meta.border, backgroundColor: meta.bg, color: meta.color }}
                    dir="ltr"
                  >
                    <span className="mono text-base font-bold leading-none tabular">{entry.score}</span>
                    <span className="mono mt-1 text-[7px] font-semibold uppercase leading-none tracking-[0.08em]">
                      {entry.verdict}
                    </span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      dir="auto"
                      className={`block truncate text-xs font-medium text-white/90 sm:text-sm ${urdu ? 'font-urdu' : ''}`}
                    >
                      {entry.preview}
                    </span>
                    <span className={`mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[9px] uppercase tracking-[0.08em] text-muted ${urdu ? 'font-urdu tracking-normal' : ''}`}>
                      <span>{entry.inputKind}</span>
                      <span aria-hidden="true">·</span>
                      <time dateTime={entry.createdAt}>{formatWhen(entry.createdAt, lang)}</time>
                      {entry.simulated && (
                        <span className="rounded-full border border-suspicious/40 bg-suspicious/10 px-1.5 py-0.5 text-[8px] text-suspicious">
                          {ui.simulatedBadge}
                        </span>
                      )}
                    </span>
                    <span className={`mt-2 inline-flex items-center gap-1.5 text-[10px] font-semibold text-accent opacity-80 group-hover:opacity-100 ${urduClass}`}>
                      <RefreshIcon size={11} />
                      {ui.checkAgain}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onRemove(entry)}
                  aria-label={`${ui.removeEntry}: ${entry.preview.slice(0, 48)}`}
                  title={ui.removeEntry}
                  className="focus-ring m-2 inline-flex h-11 w-11 shrink-0 items-center justify-center self-start rounded-xl text-muted transition-colors hover:bg-dangerous/10 hover:text-red-200"
                >
                  <TrashIcon size={14} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
