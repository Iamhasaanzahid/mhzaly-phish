import type { Language } from '../lib/types';
import type { UiStrings } from '../lib/i18n';

interface FooterProps {
  lang: Language;
  ui: UiStrings;
}

export function Footer({ lang, ui }: FooterProps) {
  const urduClass = lang === 'urdu' ? 'font-urdu' : '';
  return (
    <footer className="mt-12 border-t border-white/[0.06] pb-10 pt-7">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-accent">
            {ui.builtFor}
          </p>
          <p className={`mt-1.5 max-w-xl text-xs leading-relaxed text-muted ${urduClass}`}>
            {ui.footerNote}
          </p>
        </div>
        <p className={`shrink-0 font-mono text-[10px] uppercase tracking-[0.14em] text-muted ${urduClass}`}>
          {ui.madeIn}
        </p>
      </div>
    </footer>
  );
}
