import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { crx } from "@crxjs/vite-plugin";
import path from "node:path";
import manifest from "./manifest.config";

export default defineConfig(({ isPreview }) => ({
  plugins: [react(), !isPreview && crx({ manifest })],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    host: "127.0.0.1",
    hmr: { port: 5173 },
    cors: {
      origin: [/chrome-extension:\/\//],
    },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        popup: path.resolve(__dirname, "popup.html"),
        results: path.resolve(__dirname, "results.html"),
        offscreen: path.resolve(__dirname, "offscreen.html"),
      },
    },
  },
}));
