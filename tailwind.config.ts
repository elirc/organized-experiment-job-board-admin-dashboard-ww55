import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#16213a",
        mist: "#f6f7fb",
        forest: "#256a4f",
        coral: "#d95f48",
        amber: "#b7791f",
        grape: "#6554c0"
      },
      boxShadow: {
        panel: "0 16px 40px rgba(22, 33, 58, 0.08)"
      }
    }
  },
  plugins: []
};

export default config;
