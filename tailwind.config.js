/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: '#07111F',
        midnight: '#0D1B2A',
        orange: {
          DEFAULT: '#FF6B1A',
          500: '#FF6B1A',
          600: '#e55a0f',
        },
        amber: {
          DEFAULT: '#FFB000',
          500: '#FFB000',
        },
        gray: {
          cool: '#AAB6C5',
        },
        emerald: {
          DEFAULT: '#22C55E',
          500: '#22C55E',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Oswald', 'Inter', 'sans-serif'],
      },
      backgroundImage: {
        'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
        'hero-gradient': 'linear-gradient(135deg, #07111F 0%, #0D1B2A 50%, #1a2744 100%)',
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'spin-slow': 'spin 8s linear infinite',
        'float': 'float 6s ease-in-out infinite',
        'countdown': 'countdown 1s ease-in-out',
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
}
