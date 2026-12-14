import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        school: {
          teal: "#0d9488",
          tealLight: "#ccfbf1",
          blue: "#0284c7",
          blueLight: "#e0f2fe",
          indigo: "#4f46e5",
          gold: "#d97706",
          goldLight: "#fef3c7",
        },
      },
      fontFamily: {
        sans: ["var(--font-sarabun)", "sans-serif"],
        display: ["var(--font-prompt)", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
