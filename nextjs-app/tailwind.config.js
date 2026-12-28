/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/admin_legacy/**/*.{js,ts,jsx,tsx,mdx}'
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#FFF0F5',
          100: '#FCE4EC',
          500: '#EC4899',
          600: '#D81B60',
          700: '#AD1457'
        }
      }
    }
  },
  plugins: []
};
