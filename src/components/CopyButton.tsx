import { useEffect, useRef, useState } from 'react';
import { copyText } from '../lib/clipboard';
import { CheckIcon, CopyIcon } from './Icons';

interface CopyButtonProps {
  text: string;
  label: string;
  copiedLabel: string;
  failedLabel: string;
  className?: string;
}

export function CopyButton({ text, label, copiedLabel, failedLabel, className = '' }: CopyButtonProps) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, []);

  const handleCopy = async () => {
    const ok = await copyText(text);
    setState(ok ? 'copied' : 'failed');
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState('idle'), 1800);
  };

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      aria-live="polite"
      className={`focus-ring inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 font-mono text-[9px] uppercase tracking-[0.1em] transition-colors hover:border-accent/40 hover:text-accent ${
        state === 'copied' ? 'border-safe/40 text-safe' : state === 'failed' ? 'border-dangerous/40 text-dangerous' : 'text-mist'
      } ${className}`}
    >
      {state === 'copied' ? <CheckIcon size={12} /> : <CopyIcon size={12} />}
      {state === 'idle' ? label : state === 'copied' ? copiedLabel : failedLabel}
    </button>
  );
}
