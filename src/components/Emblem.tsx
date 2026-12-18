import { useId } from 'react';

export function Emblem({ size = 42, className = '' }: { size?: number; className?: string }) {
  const id = useId().replace(/:/g, '');
  const gradientId = `emblem-gradient-${id}`;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id={gradientId} x1="8" y1="4" x2="41" y2="44" gradientUnits="userSpaceOnUse">
          <stop stopColor="#00F0FF" />
          <stop offset="1" stopColor="#3B82F6" />
        </linearGradient>
      </defs>
      <path
        d="M24 3.5 41.5 13.2v21.6L24 44.5 6.5 34.8V13.2L24 3.5Z"
        fill="rgba(0,240,255,0.05)"
        stroke={`url(#${gradientId})`}
        strokeWidth="1.4"
      />
      <path
        d="M24 9.5 36 16v14.2L24 37.8 12 30.2V16l12-6.5Z"
        stroke="#00F0FF"
        strokeOpacity="0.45"
        strokeWidth="1"
      />
      <path
        d="M15.5 29.5v-11l8.5 5.7 8.5-5.7v11"
        stroke="#EAFBFF"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="24" cy="24.2" r="1.9" fill="#00F0FF" />
    </svg>
  );
}
