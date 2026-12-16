/** @type {import('tailwindcss').Config} */

const palette = {
  poe: {
    text: "#a38d6d",
    orange: "#af6025",
  },
  ink: {
    950: "#0a0806",
    900: "#110e0b",
    850: "#16120e",
    800: "#1d1813",
    700: "#2a2219",
    600: "#3a2f23",
    500: "#4d3f2f",
  },
  gold: {
    DEFAULT: "#c8a96e",
    dim: "#a38d6d",
    bright: "#ecd39a",
    deep: "#8a6a35",
  },
  parch: {
    DEFAULT: "#d8ccb8",
    dim: "#a89c89",
    faint: "#7c7264",
  },
  mod: {
    magic: "#8888ff",
    rare: "#ffff77",
    unique: "#af6025",
    fractured: "#a29162",
    desecrated: "#c792ea",
    crafted: "#b4b4ff",
    corrupted: "#d20000",
    property: "#7f7f7f",
  },
  good: "#86c56b",
  bad: "#d9725f",
};

export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: { ...palette },
      fontFamily: {
        display: ['"Fontin SmallCaps"', '"Fontin"', "Cinzel", "Georgia", "serif"],
        sans: [
          "Inter",
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "sans-serif",
        ],
      },
      backgroundImage: {
        poe: "url('/src/assets/poe-bg.jpg')",
      },
      boxShadow: {
        panel: "0 10px 40px rgba(0,0,0,0.55), inset 0 1px 0 rgba(236,211,154,0.06)",
      },
    },
  },
  plugins: [],
};
