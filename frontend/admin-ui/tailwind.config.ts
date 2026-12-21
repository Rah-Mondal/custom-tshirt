import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          DEFAULT: '#0F172A',
          soft: '#1E293B',
          muted: '#64748B',
          faint: '#94A3B8',
        },
        paper: {
          DEFAULT: '#FFFFFF',
          soft: '#F8FAFC',
          sunk: '#F1F5F9',
          line: '#E2E8F0',
        },
        accent: {
          50: '#EEF2FF',
          100: '#E0E7FF',
          200: '#C7D2FE',
          500: '#6366F1',
          600: '#4F46E5',
          700: '#4338CA',
        },
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(15,23,42,.04), 0 6px 20px -10px rgba(15,23,42,.14)',
        lift: '0 2px 4px rgba(15,23,42,.06), 0 16px 36px -14px rgba(15,23,42,.22)',
      },
      keyframes: {
        shimmer: { '100%': { transform: 'translateX(100%)' } },
        'slide-in': {
          '0%': { opacity: '0', transform: 'translateX(12px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
      },
      animation: {
        shimmer: 'shimmer 1.6s infinite',
        'slide-in': 'slide-in .25s ease-out both',
      },
    },
  },
  plugins: [],
};

export default config;
