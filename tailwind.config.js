/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
      },
      colors: {
        primary: '#3B82F6',
        secondary: '#10B981',
        background: '#F7F7F9',
        surface: '#FFFFFF',
        text: {
          main: '#1F2937',
          muted: '#6B7280',
        },
        border: '#E5E7EB'
      }
    },
  },
  plugins: [],
}