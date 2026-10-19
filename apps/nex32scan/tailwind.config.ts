import type { Config } from 'tailwindcss';
export default {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'monospace'],
      },
      colors: {
        nex: {
          bg: 'var(--nex-bg)',
          surface: 'var(--nex-surface)',
          raised: 'var(--nex-surface-raised)',
          border: 'var(--nex-border)',
          ink: 'var(--nex-text)',
          muted: 'var(--nex-text-secondary)',
          accent: 'var(--nex-accent)',
          gold: 'var(--nex-gold)',
          'gold-ink': 'var(--nex-gold-ink)',
          'gold-hover': 'var(--nex-gold-hover)',
        },
      },
    },
  },
  plugins: [],
} satisfies Config;