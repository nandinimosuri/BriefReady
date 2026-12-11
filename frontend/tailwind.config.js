/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        navy: {
          950: '#170a36',
          900: '#22104a',
          800: '#311a68',
          700: '#45278a',
        },
        electric: {
          50: '#f5f3ff',
          100: '#ede9fe',
          200: '#ddd6fe',
          300: '#c4b5fd',
          500: '#8b5cf6',
          600: '#7c3aed',
          700: '#6d28d9',
        },
        cyanbrand: {
          50: '#fdf4ff',
          100: '#fae8ff',
          500: '#c026d3',
          600: '#9333ea',
        },
        lavender: {
          50: '#faf8ff',
          100: '#f3efff',
          200: '#e9e2ff',
        },
      },
      boxShadow: {
        card: '0 2px 10px -2px rgba(76, 29, 149, 0.06), 0 1px 3px rgba(76, 29, 149, 0.04)',
        elevated: '0 16px 36px -10px rgba(76, 29, 149, 0.16), 0 4px 12px -4px rgba(76, 29, 149, 0.06)',
        glow: '0 0 32px -6px rgba(124, 58, 237, 0.35)',
      },
      keyframes: {
        fadeSlideUp: {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        modalPop: {
          '0%': { opacity: '0', transform: 'scale(0.97) translateY(6px)' },
          '100%': { opacity: '1', transform: 'scale(1) translateY(0)' },
        },
        floatSlow: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-7px)' },
        },
        floatDelayed: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(6px)' },
        },
      },
      animation: {
        'fade-slide-up': 'fadeSlideUp 0.28s ease-out both',
        'modal-pop': 'modalPop 0.2s ease-out both',
        'float-slow': 'floatSlow 5s ease-in-out infinite',
        'float-delayed': 'floatDelayed 6s ease-in-out 0.8s infinite',
      },
    },
  },
  plugins: [],
}
