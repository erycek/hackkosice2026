import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "@retroscope/protocol": path.resolve(
        __dirname,
        "../../packages/protocol/src/index.ts",
      ),
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      "/auth": {
        target: "http://localhost:3001",
        // /auth/callback is a CLIENT-side React Router route (Google redirects
        // here after OAuth consent). Returning a non-undefined value from
        // `bypass` tells Vite to serve index.html instead of proxying.
        bypass: (req) => {
          if (req.url?.startsWith("/auth/callback")) return "/index.html";
        },
      },
      "/teams": "http://localhost:3001",
      "/sprints": "http://localhost:3001",
      "/flags": "http://localhost:3001",
      "/action-items": "http://localhost:3001",
      "/ws": {
        target: "ws://localhost:3001",
        ws: true,
      },
    },
  },
});
