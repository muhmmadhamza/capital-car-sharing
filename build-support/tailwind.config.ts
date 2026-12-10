import type { Config } from "tailwindcss";
/** Temporary theme reconstructed from the class names used in src/. Use the project's own tailwind.config. */
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: { 50: "#F1F4F9", 100: "#DCE3EE", 200: "#B9C6DC", 300: "#8FA3C4", 700: "#1E3A66", 800: "#152C4F", 900: "#0F2240", 950: "#0B1B33" },
        gold: { 400: "#E2BE62", 500: "#D4A93A", 700: "#8C6B16" },
        ink: "#111827", muted: "#5B6676", surface: "#F7F8FA",
      },
      fontFamily: { display: ["Bricolage Grotesque Variable", "sans-serif"], sans: ["Figtree Variable", "sans-serif"] },
      boxShadow: { card: "0 1px 2px rgba(11,27,51,.06), 0 8px 24px rgba(11,27,51,.06)", search: "0 8px 30px rgba(11,27,51,.15)" },
      maxWidth: { page: "80rem" },
    },
  },
  plugins: [],
};
export default config;
