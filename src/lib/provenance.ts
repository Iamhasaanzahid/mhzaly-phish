import type { CSSProperties } from 'react';
import type { Provenance } from './types';

/** Provenance tag colors from the latest UI spec. */
export const PROVENANCE_COLOR: Record<Provenance, string> = {
  'LIVE SIGNAL': '#00F0FF',
  'RULE MATCH': '#F59E0B',
  SIMULATED: '#A78BFA',
};

export function provenancePillStyle(provenance: Provenance): CSSProperties {
  const color = PROVENANCE_COLOR[provenance];
  return {
    color,
    borderColor: `${color}73`,
    backgroundColor: `${color}1A`,
  };
}
