// UI-only preview of the desktop renderer in a normal browser (mock bridge, no Electron).
//   npm run ui -w @mugsy/desktop   → http://localhost:5174
import { resolve } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  root: resolve(__dirname, "src/renderer"),
  base: "./",
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": resolve(__dirname, "src/renderer/src"),
      "@shared": resolve(__dirname, "src/shared"),
    },
    dedupe: ["react", "react-dom"],
  },
  server: { port: 5174 },
});
