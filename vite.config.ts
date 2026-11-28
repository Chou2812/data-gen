import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { crx } from "@crxjs/vite-plugin";
import path from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";
import manifest from "./manifest.config";

function resultsRoute(
  request: IncomingMessage,
  _response: ServerResponse,
  next: () => void,
) {
  if (request.url === "/results") request.url = "/results/index.html";
  next();
}

export default defineConfig(({ isPreview }) => ({
  plugins: [
    {
      name: "data-gen-results-route",
      configureServer(server) {
        server.middlewares.use(resultsRoute);
      },
      configurePreviewServer(server) {
        server.middlewares.use(resultsRoute);
      },
    },
    react(),
    !isPreview && crx({ manifest }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    host: "localhost",
    hmr: { port: 5173 },
    cors: {
      origin: [/chrome-extension:\/\//],
    },
  },
  preview: {
    port: 5173,
    strictPort: true,
    host: "localhost",
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: path.resolve(__dirname, "index.html"),
        results: path.resolve(__dirname, "results.html"),
        resultsWeb: path.resolve(__dirname, "results/index.html"),
        offscreen: path.resolve(__dirname, "offscreen.html"),
      },
    },
  },
}));
