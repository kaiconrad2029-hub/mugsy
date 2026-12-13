import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { readFileSync } from "node:fs";

// The version shown on the site always matches the desktop app's package.json.
const appVersion = JSON.parse(readFileSync(new URL("../desktop/package.json", import.meta.url), "utf8")).version as string;

// `base: "./"` makes the build work on Vercel, Netlify AND GitHub Pages sub-paths.
export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss()],
  define: { __APP_VERSION__: JSON.stringify(appVersion) },
  resolve: { dedupe: ["react", "react-dom"] },
});
