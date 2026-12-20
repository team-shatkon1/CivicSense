/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        heading: ['Manrope', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        bg: 'var(--color-bg)',
        surface: 'var(--color-surface)',
        'surface-muted': 'var(--color-surface-muted)',
        'text-primary': 'var(--color-text-primary)',
        'text-secondary': 'var(--color-text-secondary)',
        border: 'var(--color-border)',
        'border-strong': 'var(--color-border-strong)',
        brand: {
          DEFAULT: 'var(--color-brand)',
          hover: 'var(--color-brand-hover)',
          tint: 'var(--color-brand-tint)',
          fg: 'var(--color-brand-fg)',
        },
        nav: {
          DEFAULT: 'var(--color-nav)',
          hover: 'var(--color-nav-hover)',
          border: 'var(--color-nav-border)',
          text: 'var(--color-nav-text)',
          muted: 'var(--color-nav-muted)',
        },
        accent: 'var(--color-accent)',
        status: {
          critical: '#DC2626',
          high: '#EA580C',
          medium: '#CA8A04',
          low: '#16A34A',
          resolved: '#0D9488',
          review: '#2563EB',
        },
      },
      borderRadius: {
        sm: '6px',
        md: '8px',
        lg: '10px',
        xl: '12px',
      },
      boxShadow: {
        xs: '0 1px 2px 0 rgba(16, 42, 43, 0.04)',
        sm: '0 1px 3px 0 rgba(16, 42, 43, 0.06), 0 1px 2px -1px rgba(16, 42, 43, 0.04)',
        panel: '0 8px 24px -6px rgba(16, 42, 43, 0.12)',
      },
    },
  },
  plugins: [],
};
