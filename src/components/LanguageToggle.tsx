import type { Language } from '../lib/types';
import { LANGUAGE_META, LANGUAGE_ORDER } from '../lib/i18n';

interface LanguageToggleProps {
  lang: Language;
  onChange: (language: Language) => void;
  label: string;
}

export function LanguageToggle({ lang, onChange, label }: LanguageToggleProps) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex shrink-0 items-center gap-0.5 rounded-full border border-white/10 bg-white/[0.03] p-0.5"
    >
      {LANGUAGE_ORDER.map((code) => {
        const meta = LANGUAGE_META[code];
        const active = code === lang;
        return (
          <button
            key={code}
            type="button"
            lang={meta.htmlLang}
            aria-pressed={active}
            onClick={() => onChange(code)}
            // Only pull in the 239 KB Nastaliq face when Urdu is actually active;
            // in Roman/English mode the "اردو" label uses the system Arabic fallback.
            className={`focus-ring inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full px-2 text-[10px] leading-none transition-colors ${
              code === 'urdu' && lang === 'urdu' ? 'font-urdu text-[11px]' : 'font-mono'
            } ${
              active
                ? 'bg-accent font-bold text-ink'
                : 'text-mist hover:bg-white/[0.05] hover:text-white'
            }`}
          >
            {meta.short}
            {meta.short !== meta.label && <span className="sr-only"> {meta.label}</span>}
          </button>
        );
      })}
    </div>
  );
}
