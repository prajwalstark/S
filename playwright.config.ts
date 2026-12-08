import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests. By default they build-and-serve nothing: run `npm run build`
 * first and the config starts `next start` on port 3200. Point E2E_BASE_URL at
 * an already running server (e.g. `next dev`) to skip that.
 */
const external = process.env.E2E_BASE_URL;
const baseURL = external ?? "http://localhost:3200";

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: { baseURL, trace: "off" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] }, grep: /@mobile/ },
  ],
  webServer: external
    ? undefined
    : { command: "npx next start -p 3200", url: baseURL, reuseExistingServer: true, timeout: 120_000 },
});
