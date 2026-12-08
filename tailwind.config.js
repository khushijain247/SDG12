/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        soil: '#3E2F23',
        bark: '#6B4F3A',
        clay: '#B85C38',
        mustard: '#D9A441',
        olive: '#5F6F3A',
        moss: '#7C8C5B',
        sage: '#A3B18A',
        sand: '#EADFCB',
        cream: '#F6F0E4',
        paper: '#FBF8F2',
        rust: '#9E3B2B',
      },
      fontFamily: {
        display: ['Fraunces', '"Noto Sans Devanagari"', '"Noto Sans Kannada"', 'Georgia', 'serif'],
        sans: ['"DM Sans"', '"Noto Sans Devanagari"', '"Noto Sans Kannada"', 'system-ui', 'sans-serif'],
      },
      borderRadius: { xl2: '1.25rem' },
    },
  },
  plugins: [],
};
