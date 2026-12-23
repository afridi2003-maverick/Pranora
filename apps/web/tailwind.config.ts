import type { Config } from 'tailwindcss';

/**
 * A colour from globals.css. Tailwind writes nothing at all for `bg-accent/20` when the colour is a
 * plain `var()`, so classes with an opacity are mixed here.
 */
const token = (name: string) =>
  (({ opacityValue }: { opacityValue?: string | number }) =>
    opacityValue === undefined || Number.isNaN(Number(opacityValue))
      ? `var(${name})`
      : `color-mix(in srgb, var(${name}) ${Number(opacityValue) * 100}%, transparent)`) as unknown as string;

const config: Config = {
  darkMode: ['class', '[data-theme="dark"]'],
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './features/**/*.{js,ts,jsx,tsx,mdx}',
    '../../packages/ui/src/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        primary: token('--color-accent'),
        accent: token('--color-accent'),
        star: token('--color-star'),
        btn: {
          primary: token('--btn-primary-bg'),
          'primary-text': token('--btn-primary-text'),
        },
        green: {
          50: token('--color-green-50'),
          100: token('--color-green-100'),
          200: token('--color-green-200'),
          300: token('--color-green-300'),
          400: token('--color-green-400'),
          500: token('--color-green-500'),
          600: token('--color-green-600'),
          700: token('--color-green-700'),
          800: token('--color-green-800'),
          900: token('--color-green-900'),
          // Near-black green, for text on white or light green in both themes
          ink: '#10140F',
        },
        lime: {
          300: token('--color-lime-300'),
          400: token('--color-lime-400'),
          500: token('--color-lime-500'),
        },
        emergency: {
          50: token('--color-emergency-50'),
          500: token('--color-emergency-500'),
          600: token('--color-emergency-600'),
          700: token('--color-emergency-700'),
        },
        danger: {
          DEFAULT: token('--text-danger'),
          soft: token('--surface-danger'),
          line: token('--border-danger'),
        },
        warning: {
          DEFAULT: token('--text-warning'),
          soft: token('--surface-warning'),
          line: token('--border-warning'),
          solid: token('--surface-warning-solid'),
        },
        app: {
          bg: token('--bg-app'),
          card: token('--surface-card'),
          elevated: token('--surface-elevated'),
          tinted: token('--surface-tinted'),
          glass: token('--surface-glass'),
        },
        surface: {
          secondary: token('--surface-secondary'),
        },
        content: {
          primary: token('--text-primary'),
          secondary: token('--text-secondary'),
          disabled: token('--text-disabled'),
          inverse: token('--text-inverse'),
        },
        stroke: {
          subtle: token('--border-subtle'),
          medium: token('--border-medium'),
          active: token('--border-active'),
          focus: token('--border-focus'),
          glass: token('--border-glass'),
        },
      },
      fontFamily: {
        bangla: ['var(--font-bangla)'],
        english: ['var(--font-english)'],
      },
      borderRadius: {
        sm: 'var(--radius-sm)',
        md: 'var(--radius-md)',
        card: 'var(--radius-card)',
        lg: 'var(--radius-lg)',
        frame: 'var(--radius-frame)',
        xl: 'var(--radius-xl)',
        pill: 'var(--radius-pill)',
      },
      boxShadow: {
        1: 'var(--shadow-1)',
        2: 'var(--shadow-2)',
        3: 'var(--shadow-3)',
      },
    },
  },
  plugins: [],
};

export default config;
