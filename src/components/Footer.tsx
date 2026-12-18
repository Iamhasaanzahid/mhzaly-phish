import type { Language } from '../lib/types';
import type { UiStrings } from '../lib/i18n';

interface FooterProps {
  lang: Language;
  ui: UiStrings;
}

export function Footer({ lang, ui }: FooterProps) {
  const urduClass = lang === 'urdu' ? 'font-urdu' : '';
  return (
    <footer className="mt-auto border-t border-white/[0.07] pb-8 pt-5">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-accent">
          {ui.builtFor}
        </p>
        <p className={`mt-2 text-[11px] leading-relaxed text-mist ${urduClass} ${lang === 'urdu' ? 'leading-loose' : ''}`}>
          {ui.privacyNote}
        </p>
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <p className={`text-[11px] leading-relaxed text-muted ${urduClass} ${lang === 'urdu' ? 'leading-loose' : ''}`}>
            {ui.footerNote}
          </p>
          <p className={`font-mono text-[9px] uppercase tracking-[0.12em] text-muted ${urduClass}`}>
            {ui.madeIn}
          </p>
        </div>
      </div>
    </footer>
  );
}
