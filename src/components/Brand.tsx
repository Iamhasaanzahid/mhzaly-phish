import { Emblem } from './Emblem';

interface BrandProps {
  tagline: string;
  rtl?: boolean;
}

export function Brand({ tagline, rtl = false }: BrandProps) {
  return (
    <div className="flex items-center gap-2">
      <Emblem size={32} className="shrink-0" />
      <div className="min-w-0 leading-none">
        <div className="font-sans text-[17px] font-bold leading-none tracking-[0.18em] text-white">
          MHZALY
        </div>
        <div
          className={
            rtl
              ? 'mt-1 whitespace-nowrap font-urdu text-[10px] leading-none text-muted'
              : 'mt-1 whitespace-nowrap font-mono text-[8px] uppercase tracking-[0.08em] text-muted'
          }
        >
          {tagline}
        </div>
      </div>
    </div>
  );
}
