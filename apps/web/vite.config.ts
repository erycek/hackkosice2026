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
      "/auth": "http://localhost:3001",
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
