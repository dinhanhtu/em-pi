import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// `bun run dev:mobile` proxies to a running dashboard server for live API data.
export default defineConfig({
  plugins: [react()],
  build: { outDir: "dist", emptyOutDir: true },
  server: { proxy: { "/api": "http://127.0.0.1:4790", "/login": "http://127.0.0.1:4790" } },
});
