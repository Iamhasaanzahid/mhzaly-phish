import { Emblem } from './Emblem';

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <Emblem size={compact ? 34 : 40} />
      <div className="leading-none">
        <div className="font-sans text-[1.05rem] font-bold tracking-[0.18em] text-white">
          MHZALY
        </div>
        {!compact && (
          <div className="mt-1.5 font-mono text-[9px] uppercase tracking-[0.18em] text-muted">
            Pakistani phishing checker
          </div>
        )}
      </div>
    </div>
  );
}
