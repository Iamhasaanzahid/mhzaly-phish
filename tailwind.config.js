/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#05080F',
        card: '#0B111E',
        card2: '#111A2C',
        line: 'rgba(148, 163, 184, 0.14)',
        accent: '#00F0FF',
        safe: '#10B981',
        suspicious: '#F59E0B',
        dangerous: '#EF4444',
        sim: '#A78BFA',
        mist: '#9FB1C8',
        muted: '#8194AD',
      },
      fontFamily: {
        sans: ['"Space Grotesk"', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
        urdu: ['"Noto Nastaliq Urdu"', '"Jameel Noori Nastaleeq"', '"Space Grotesk"', 'serif'],
      },
      boxShadow: {
        glow: '0 0 0 1px rgba(0,240,255,0.18), 0 18px 60px -24px rgba(0,240,255,0.35)',
        card: '0 24px 60px -32px rgba(0,0,0,0.9)',
      },
      keyframes: {
        rise: {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '200% 0' },
          '100%': { backgroundPosition: '-200% 0' },
        },
        pulseSoft: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.45' },
        },
        sweep: {
          '0%': { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(320%)' },
        },
      },
      animation: {
        rise: 'rise 0.35s ease-out both',
        shimmer: 'shimmer 1.4s linear infinite',
        pulseSoft: 'pulseSoft 1.8s ease-in-out infinite',
        sweep: 'sweep 1.1s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
