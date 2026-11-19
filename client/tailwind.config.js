/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        linkedin: {
          blue: '#0A66C2',
          dark: '#004182',
          light: '#378FE9',
          bg: '#F3F2EF',
        },
      },
    },
  },
  plugins: [],
}

