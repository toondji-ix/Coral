/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./App.{js,jsx,ts,tsx}", "./src/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        bond: {
          pink: "#FF5C8A",
          purple: "#7B61FF",
          ink: "#382B35",
          muted: "#8F8089",
          canvas: "#FFF9FB",
          blush: "#FFF0F5",
          lilac: "#F2EFFF",
          success: "#27AE60",
        },
      },
    },
  },
  plugins: [],
};
