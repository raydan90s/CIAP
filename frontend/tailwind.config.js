/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'media',
  theme: {
    extend: {
      colors: {
        marca: {
          50: '#eef6ff', 100: '#d9eaff', 200: '#bcdaff', 300: '#8ec2ff', 400: '#599fff',
          500: '#337afc', 600: '#1d5cf1', 700: '#1547de', 800: '#183bb4', 900: '#1a378e',
        },
      },
      keyframes: { aparecer: { from: { opacity: 0, transform: 'translateY(4px)' }, to: { opacity: 1, transform: 'none' } } },
      animation: { aparecer: 'aparecer 180ms ease-out' },
    },
  },
  plugins: [],
}
