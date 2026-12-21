// Design tokens. The app uses a dark theme by default; templates refer to these
// numbered colours (for example `bg-black-2`, `text-gray-1`, `text-green-1`).
const defaultTheme = require('tailwindcss/defaultTheme')

// Bundled fonts (see `src/assets/styles/fonts.css`), then a Noto Sinhala
// fallback for Sinhala text, then the platform fonts while they load.
const serif = ['"Literata Variable"', 'Literata', '"Noto Serif Sinhala Variable"', '"Noto Serif Sinhala"', 'Georgia', 'Cambria', '"Times New Roman"', 'Times', 'serif']
const sans = ['"Inter Variable"', 'Inter', '"Noto Sans Sinhala Variable"', '"Noto Sans Sinhala"', ...defaultTheme.fontFamily.sans]

module.exports = {
  content: ['./src/**/*.{vue,js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        serif, // reading text: chapters, headings, the editor
        sans // the app interface (default)
      },
      colors: {
        black: {
          1: '#0F0F10', // page background
          2: '#1A1A1C', // cards and header
          3: '#222224', // inputs and raised surfaces
          4: '#27272A', // borders
          5: '#050506' // overlays on images
        },
        gray: {
          1: '#F3F4F6', // primary text
          2: '#9CA3AF' // secondary text
        },
        blue: {
          1: '#2563EB',
          2: '#3B82F6', // primary actions
          3: '#60A5FA' // links and focus rings
        },
        red: {
          1: '#EF4444' // errors
        },
        green: {
          1: '#22C55E' // success and published state
        },
        amber: {
          1: '#F59E0B' // warnings
        }
      },
      boxShadow: {
        card: '0 4px 12px rgba(0, 0, 0, 0.4)'
      },
      borderRadius: {
        xl: '1rem'
      }
    }
  },
  plugins: []
}
