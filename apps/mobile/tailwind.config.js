const path = require('path');

module.exports = {
  content: [
    path.join(__dirname, 'app/**/*.{js,jsx,ts,tsx}'),
    path.join(__dirname, 'components/**/*.{js,jsx,ts,tsx}'),
    path.join(__dirname, 'features/**/*.{js,jsx,ts,tsx}'),
    path.resolve(__dirname, '../../packages/ui/src/**/*.{js,jsx,ts,tsx}'),
  ],
  theme: {
    extend: {
      colors: {
        primary: '#2F7B53',
        emergency: '#FF0000',
        green: {
          50: '#E1F3E1',
          100: '#B8E6B5',
          200: '#8CD2A3',
          300: '#6BBF8B',
          400: '#4BA772',
          500: '#3A9A63',
          600: '#2F7B53',
          700: '#256E4C',
          800: '#1D5A3F',
          900: '#154537',
        },
      },
    },
  },
  plugins: [],
};
