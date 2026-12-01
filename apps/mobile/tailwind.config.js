/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: { extend: { colors: { navy: { 900: "#0f2a43" }, brand: { navy: { 900: "#0f2a43" }, teal: { 600: "#0d9488" } } } } },
  plugins: [],
};
