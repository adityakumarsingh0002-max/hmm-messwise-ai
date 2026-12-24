/** @type {import('tailwindcss').Config} */
const steel = {
  50: '#f5f6f8', 100: '#ebedf1', 200: '#dcdfe6', 300: '#c1c6d0', 400: '#949cab',
  500: '#646c7c', 600: '#4b5261', 700: '#3a3148', 800: '#38153f', 900: '#2a0f31', 950: '#1b0820',
};
const coriander = {
  50: '#eaf7ef', 100: '#d3efdd', 200: '#a9dfbd', 300: '#74c794', 400: '#3fa96b', 500: '#23935250',
  600: '#1c8049', 700: '#14683a', 800: '#0f522e', 900: '#0b3d22',
};
coriander[500] = '#239352';

export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: '#2a0f31', soft: '#5d4b64', 700: '#4a2055', 800: '#38153f', 950: '#1b0820' },
        steel,
        slate: steel,
        brand: coriander,
        coriander,
        turmeric: { 50: '#fff8e3', 100: '#ffeeb8', 200: '#ffe07f', 400: '#ffc72e', 500: '#ffb800', 600: '#e39d00', 800: '#7a4d00' },
        // Data colours. One meaning each, everywhere in the product.
        replied: '#1c8049',
        silent: '#6d3580',
        spare: '#2b62df',
        waste: '#a8692f',
        short: '#cf2f2a',
      },
      fontFamily: { sans: ['"Anek Latin Variable"', 'ui-sans-serif', 'system-ui', 'sans-serif'] },
      fontSize: {
        xs: ['0.8125rem', '1.15rem'],
        sm: ['0.9375rem', '1.4rem'],
        base: ['1.0625rem', '1.6rem'],
      },
      borderRadius: { panel: '1.5rem' },
    },
  },
  plugins: [],
};
