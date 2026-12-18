import type { Language } from '../lib/types';
import type { UiStrings } from '../lib/i18n';
import { Brand } from './Brand';
import { LanguageToggle } from './LanguageToggle';
import { HistoryIcon } from './Icons';

export type AppView = 'check' | 'history' | 'about';

interface HeaderProps {
  lang: Language;
  onLanguageChange: (language: Language) => void;
  view: AppView;
  onViewChange: (view: AppView) => void;
  historyCount: number;
  ui: UiStrings;
}

export function Header({ lang, onLanguageChange, view, onViewChange, historyCount, ui }: HeaderProps) {
  const navItems: { view: AppView; label: string }[] = [
    { view: 'check', label: ui.navCheck },
    { view: 'history', label: ui.navHistory },
    { view: 'about', label: ui.navAbout },
  ];
  const urduClass = lang === 'urdu' ? 'font-urdu' : '';

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-ink/90 backdrop-blur-md">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex items-center justify-between gap-2 py-2.5">
          <button
            type="button"
            onClick={() => onViewChange('check')}
            className="focus-ring rounded-lg text-start"
            aria-label="MHZALY home"
          >
            <Brand compact={lang === 'urdu'} />
          </button>
          <LanguageToggle lang={lang} onChange={onLanguageChange} label={ui.langToggleLabel} />
        </div>

        <nav aria-label="Main" className="-mx-1 flex items-center gap-1 overflow-x-auto pb-1.5 no-scrollbar">
          {navItems.map((item) => {
            const active = view === item.view;
            return (
              <button
                key={item.view}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onViewChange(item.view)}
                className={`focus-ring inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${urduClass} ${
                  active
                    ? 'border-accent/30 bg-accent/[0.09] text-accent'
                    : 'border-transparent text-mist hover:bg-white/[0.04] hover:text-white'
                }`}
              >
                {item.view === 'history' && <HistoryIcon size={13} />}
                {item.label}
                {item.view === 'history' && historyCount > 0 && (
                  <span
                    className={`mono rounded-full px-1.5 py-0.5 text-[9px] leading-none ${
                      active ? 'bg-accent/20 text-accent' : 'bg-white/[0.06] text-muted'
                    }`}
                  >
                    {historyCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
