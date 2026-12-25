import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: { 950: "#06091B", 900: "#0C102B", 800: "#101536" },
        violet: { 500: "#7C4DFF", 600: "#5E3FF8" },
      },
    },
  },
  plugins: [],
};
export default config;
