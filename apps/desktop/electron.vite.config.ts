import { resolve } from "node:path";
import { defineConfig } from "electron-vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  main: {
    build: {
      // keep node deps (imapflow, pdf-parse…) as real node_modules
      externalizeDeps: true,
      rollupOptions: {
        input: {
          index: resolve(__dirname, "src/main/index.ts"),
          // the stdio MCP server AI apps launch to reach Mugsy's tools
          "mcp-bridge": resolve(__dirname, "src/main/mcp-bridge.ts"),
        },
      },
    },
  },
  preload: {
    build: {
      externalizeDeps: true,
      rollupOptions: { input: { index: resolve(__dirname, "src/preload/index.ts") } },
    },
  },
  renderer: {
    root: resolve(__dirname, "src/renderer"),
    resolve: {
      alias: {
        "@": resolve(__dirname, "src/renderer/src"),
        "@shared": resolve(__dirname, "src/shared"),
      },
      dedupe: ["react", "react-dom"],
    },
    plugins: [react(), tailwindcss()],
    build: {
      rollupOptions: { input: { index: resolve(__dirname, "src/renderer/index.html") } },
    },
  },
});
