import type { Language } from '../lib/types';
import type { UiStrings } from '../lib/i18n';

export function LoadingSkeleton({ lang, ui }: { lang: Language; ui: UiStrings }) {
  return (
    <div className="card mt-6 overflow-hidden lg:mt-0" aria-live="polite" aria-busy="true">
      <div className="h-1 w-full bg-accent/70" />
      <div className="p-5 sm:p-7">
        <div className="flex items-center justify-between gap-4">
          <div className="flex-1">
            <div className="h-3 w-24 rounded skeleton" />
            <div className="mt-4 h-9 w-48 rounded skeleton" />
            <div className="mt-3 h-3 w-64 max-w-full rounded skeleton" />
          </div>
          <div className="h-16 w-20 rounded-xl skeleton" />
        </div>
        <div className="mt-7 space-y-3">
          <div className="h-16 rounded-xl skeleton" />
          <div className="h-16 rounded-xl skeleton" />
        </div>
        <div className="mt-6 flex items-center gap-2">
          <span className="h-1.5 w-1.5 shrink-0 animate-pulseSoft rounded-full bg-accent" aria-hidden="true" />
          <p className={`font-mono text-[10px] uppercase tracking-[0.14em] text-accent ${lang === 'urdu' ? 'font-urdu text-xs' : ''}`}>
            {ui.loadingTitle}
          </p>
        </div>
        <p className={`mt-2 text-xs leading-relaxed text-muted ${lang === 'urdu' ? 'font-urdu' : ''}`}>
          {ui.loadingSub}
        </p>
      </div>
    </div>
  );
}
