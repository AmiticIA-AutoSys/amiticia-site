import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react-swc";
import path from "path";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    passWithNoTests: true,
    projects: [
      {
        // The site: components and registries, in a browser-like DOM.
        extends: true,
        test: {
          name: "site",
          environment: "jsdom",
          setupFiles: ["./src/test/setup.ts"],
          include: ["src/**/*.test.{ts,tsx}"],
          css: false,
        },
      },
      {
        // The /processos receiver (api/) and the scripts that read what it keeps: plain Node, no DOM, no React setup.
        test: {
          name: "api",
          environment: "node",
          include: ["api/**/*.test.ts", "scripts/**/*.test.ts"],
        },
      },
    ],
  },
});
