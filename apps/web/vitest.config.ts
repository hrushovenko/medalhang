import { defineConfig } from "vitest/config";

// Unit tests for pure functions, next to the code in src/. Pages are covered by Playwright
// (e2e/*.spec.ts), which Vitest must not pick up.
export default defineConfig({
  test: { include: ["src/**/*.test.ts"] },
});
