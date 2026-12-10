import { defineConfig, devices } from "@playwright/test";

// e2e runs against its own database and its own ports, so it never writes into the dev DB
// and never reuses a `pnpm dev` you have running. Only Postgres needs to be up: the API
// server command creates, migrates, wipes and seeds the e2e database before it starts.
const E2E_DATABASE_URL =
  process.env.E2E_DATABASE_URL ?? "postgres://medalhang:medalhang@localhost:5432/medalhang_e2e";
const API_PORT = 3100;
const WEB_PORT = 5174;
const WEB_URL = `http://localhost:${WEB_PORT}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: WEB_URL,
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  // Fresh servers every run: a reused server would skip the DB reset.
  webServer: [
    {
      command: "pnpm --filter @medalhang/api e2e:serve",
      url: `http://localhost:${API_PORT}/api/health`,
      reuseExistingServer: false,
      env: {
        DATABASE_URL: E2E_DATABASE_URL,
        PORT: String(API_PORT),
        WEB_ORIGIN: WEB_URL,
      },
    },
    {
      command: `pnpm --filter @medalhang/web exec vite --port ${WEB_PORT} --strictPort`,
      url: WEB_URL,
      reuseExistingServer: false,
      // vite.config.ts proxies /api to API_URL.
      env: { API_URL: `http://localhost:${API_PORT}` },
    },
  ],
});
