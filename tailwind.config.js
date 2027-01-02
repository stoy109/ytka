/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: 'rgb(var(--bg-rgb) / <alpha-value>)',
        card: 'rgb(var(--surface-rgb) / <alpha-value>)',
        elevated: 'rgb(var(--surface-soft-rgb) / <alpha-value>)',
        ink: 'rgb(var(--ink-rgb) / <alpha-value>)',
        muted: 'rgb(var(--muted-rgb) / <alpha-value>)',
        coral: 'rgb(var(--accent-rgb) / <alpha-value>)',
        'coral-ink': 'rgb(var(--bg-rgb) / <alpha-value>)',
        vocal: 'rgb(var(--vocal-rgb) / <alpha-value>)',
        'vocal-ink': 'rgb(var(--bg-rgb) / <alpha-value>)',
        danger: 'rgb(var(--danger-rgb) / <alpha-value>)',
      },
      fontFamily: {
        display: ['"Bricolage Grotesque"', 'system-ui', 'sans-serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
}
