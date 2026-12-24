/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ["react", "react-dom"],
          konva: ["konva", "react-konva"],
          zod: ["zod"],
        },
      },
    },
  },
  server: {
    host: true,
    strictPort: true,
    watch: { ignored: ["**/.worktrees/**"] },
    proxy: {
      "/api": "http://localhost:3001",
    },
  },
  preview: {
    port: 4173,
    proxy: {
      "/api": "http://localhost:3001",
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    include: ["tests/unit/**/*.test.ts", "tests/unit/**/*.test.tsx"],
    coverage: {
      provider: "v8",
      include: ["src/engine/**", "api/**"],
      // server.ts is the local dev runner, not production code
      exclude: ["api/server.ts", "api/node-shims.d.ts"],
      thresholds: { branches: 85, lines: 85, functions: 85, statements: 85 },
    },
  },
});