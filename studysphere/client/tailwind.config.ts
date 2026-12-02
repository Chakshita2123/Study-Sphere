import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        border: 'rgb(var(--orbit-border) / <alpha-value>)',
        input: 'rgb(var(--orbit-border) / <alpha-value>)',
        ring: 'rgb(var(--orbit-indigo) / <alpha-value>)',
        background: 'rgb(var(--orbit-bg) / <alpha-value>)',
        surface: 'rgb(var(--orbit-surface) / <alpha-value>)',
        foreground: 'rgb(var(--orbit-text) / <alpha-value>)',
        primary: {
          DEFAULT: 'rgb(var(--orbit-indigo) / <alpha-value>)',
          foreground: 'rgb(255 255 255 / <alpha-value>)',
        },
        teal: {
          brand: 'rgb(var(--orbit-teal) / <alpha-value>)',
        },
        secondary: {
          DEFAULT: 'rgb(var(--orbit-secondary) / <alpha-value>)',
          foreground: 'rgb(var(--orbit-text) / <alpha-value>)',
        },
        muted: {
          DEFAULT: 'rgb(var(--orbit-muted-surface) / <alpha-value>)',
          foreground: 'rgb(var(--orbit-muted) / <alpha-value>)',
        },
        accent: {
          DEFAULT: 'rgb(var(--orbit-accent-surface) / <alpha-value>)',
          foreground: 'rgb(var(--orbit-indigo) / <alpha-value>)',
        },
        success: {
          DEFAULT: 'rgb(var(--orbit-success) / <alpha-value>)',
          foreground: 'rgb(255 255 255 / <alpha-value>)',
        },
        warning: {
          DEFAULT: 'rgb(var(--orbit-warning) / <alpha-value>)',
          foreground: 'rgb(20 24 43 / <alpha-value>)',
        },
        destructive: {
          DEFAULT: 'rgb(var(--orbit-danger) / <alpha-value>)',
          foreground: 'rgb(255 255 255 / <alpha-value>)',
        },
        info: {
          DEFAULT: 'rgb(var(--orbit-info) / <alpha-value>)',
          foreground: 'rgb(255 255 255 / <alpha-value>)',
        },
        card: {
          DEFAULT: 'rgb(var(--orbit-surface) / <alpha-value>)',
          foreground: 'rgb(var(--orbit-text) / <alpha-value>)',
        },
      },
      borderRadius: {
        card: '16px',
        control: '12px',
        lg: '16px',
        md: '12px',
        sm: '8px',
      },
      boxShadow: {
        'orbit-sm': 'var(--orbit-shadow-sm)',
        'orbit-md': 'var(--orbit-shadow-md)',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Bricolage Grotesque"', 'Inter', 'system-ui', 'sans-serif'],
      },
      transitionTimingFunction: {
        orbit: 'cubic-bezier(0.16, 1, 0.3, 1)',
      },
    },
  },
  plugins: [],
};

export default config;
