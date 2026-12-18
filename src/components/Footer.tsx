import { PRIVACY_NOTE } from '../lib/copy';

export function Footer() {
  return (
    <footer className="mt-12 border-t border-white/[0.06] pb-10 pt-7">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-accent">
            Built for Banao Express
          </p>
          <p className="mt-1.5 max-w-xl text-xs leading-relaxed text-muted">
            {PRIVACY_NOTE} MHZALY is a heuristic checker, not a guarantee. False positives and
            false negatives are possible.
          </p>
        </div>
        <p className="shrink-0 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
          MHZALY · Made in Pakistan
        </p>
      </div>
    </footer>
  );
}
