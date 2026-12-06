/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: 'rgb(var(--rgb-brand-primary) / <alpha-value>)',
          hover: 'rgb(var(--rgb-brand-hover) / <alpha-value>)',
          light: 'rgb(var(--rgb-brand-secondary) / <alpha-value>)',
          deep: '#E65100',
          rust: '#A43D00',
          terracotta: '#D84315',
          amber: '#FFC107',
          gold: '#F6C453',
          highlight: 'rgb(var(--rgb-highlight) / <alpha-value>)',
          surfaceHover: 'rgb(var(--rgb-hover-surface) / <alpha-value>)',
          ink: 'rgb(var(--rgb-brand-ink) / <alpha-value>)',
        },
        shell: {
          DEFAULT: '#111827',
          deep: '#0B0F14',
          surface: '#151C26',
          elevated: '#1C2633',
          ink: '#FFF4E8',
          muted: '#A8B2C1',
        },
        info: {
          DEFAULT: 'rgb(var(--rgb-info) / <alpha-value>)',
        },
        error: {
          DEFAULT: 'rgb(var(--rgb-error) / <alpha-value>)',
        },
        /* Theme-adaptive semantic mappings used across the application */
        forest: {
          DEFAULT: 'rgb(var(--rgb-forest) / <alpha-value>)',
          hover: 'rgb(var(--rgb-forest-hover) / <alpha-value>)',
          pressed: 'rgb(var(--rgb-forest-pressed) / <alpha-value>)',
          deep: 'rgb(var(--rgb-forest-deep) / <alpha-value>)',
        },
        cream: {
          DEFAULT: 'rgb(var(--rgb-cream) / <alpha-value>)',
          surface: 'rgb(var(--rgb-cream-surface) / <alpha-value>)',
          elevated: 'rgb(var(--rgb-cream-elevated) / <alpha-value>)',
        },
        gold: {
          DEFAULT: 'rgb(var(--rgb-gold) / <alpha-value>)',
          ink: 'rgb(var(--rgb-gold-ink) / <alpha-value>)',
        },
        charcoal: {
          DEFAULT: 'rgb(var(--rgb-charcoal-green) / <alpha-value>)',
          muted: 'rgb(var(--rgb-charcoal-muted) / <alpha-value>)',
        },
        stone: {
          DEFAULT: 'rgb(var(--rgb-stone) / <alpha-value>)',
          dark: 'rgb(var(--rgb-stone-subtle) / <alpha-value>)',
        },
        terracotta: {
          DEFAULT: 'rgb(var(--rgb-terracotta) / <alpha-value>)',
          dark: 'rgb(var(--rgb-terracotta-dark) / <alpha-value>)',
        },
        success: {
          DEFAULT: 'rgb(var(--rgb-success) / <alpha-value>)',
        },
        warning: {
          DEFAULT: 'rgb(var(--rgb-warning) / <alpha-value>)',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Oswald', 'Inter', 'sans-serif'],
      },
      boxShadow: {
        'theme-sm': 'var(--shadow-sm)',
        'theme-md': 'var(--shadow-md)',
        'theme-lg': 'var(--shadow-lg)',
        'theme-accent': 'var(--shadow-accent)',
        'theme-glow': 'var(--shadow-glow)',
        'theme-glow-strong': 'var(--shadow-glow-strong)',
        'elevation-base': 'var(--elevation-base)',
        'elevation-interactive': 'var(--elevation-interactive)',
        'elevation-selected': 'var(--elevation-selected)',
        'elevation-floating': 'var(--elevation-floating)',
      },
      backgroundImage: {
        'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
        'brand-gradient': 'linear-gradient(135deg, #FF6A00 0%, #FFA447 55%, #FFC107 100%)',
        'brand-deep-gradient': 'linear-gradient(135deg, #A43D00 0%, #E65100 55%, #FF6A00 100%)',
        'gold-highlight-gradient': 'linear-gradient(120deg, #D84315 0%, #FF6A00 45%, #FFC107 100%)',
        'surface-warm-gradient': 'linear-gradient(135deg, #FFF4E8 0%, #FFE8D6 55%, #FFFFFF 100%)',
        'dark-ambient-gradient': 'radial-gradient(ellipse at top left, rgba(255, 106, 0, 0.16), transparent 55%)',
        'hero-gradient': 'linear-gradient(135deg, #0B0F14 0%, #151C26 54%, #25160B 100%)',
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'spin-slow': 'spin 8s linear infinite',
        float: 'float 6s ease-in-out infinite',
        countdown: 'countdown 1s ease-in-out',
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-20px)' },
        },
      },
    },
  },
  plugins: [],
};
