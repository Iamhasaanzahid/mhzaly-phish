import { Brand } from './Brand';

export function Header() {
  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-ink/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <a href="#checker" className="focus-ring rounded-lg" aria-label="MHZALY home">
          <Brand />
        </a>
        <div className="flex shrink-0 items-center gap-2">
          <span className="hidden items-center gap-1.5 rounded-full border border-line bg-accent/[0.04] px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.14em] text-accent sm:inline-flex">
            <span className="h-1.5 w-1.5 animate-pulseSoft rounded-full bg-accent" aria-hidden="true" />
            Live DNS + rules
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.14em] text-mist">
            <span className="h-1.5 w-1.5 rounded-full bg-safe" aria-hidden="true" />
            No login
          </span>
        </div>
      </div>
    </header>
  );
}
