import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3100);

// The main flows, run on Safari's engine (an iPhone) and Firefox when CROSS_BROWSER=1 (the "browsers" CI job).
const CORE_FLOWS = /\/(checker|questions|act|cases|photo|tools|claude)\.spec\.ts$/;
const crossBrowser = process.env.CROSS_BROWSER
  ? [
      { name: "iphone", use: { ...devices["iPhone 13"] }, testMatch: CORE_FLOWS },
      { name: "firefox", use: { ...devices["Desktop Firefox"], viewport: { width: 1280, height: 900 } }, testMatch: [CORE_FLOWS, /\/keyboard\.spec\.ts$/] },
    ]
  : [];

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 2,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  timeout: 60_000,
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [
    // Uses the installed Google Chrome so no browser download is needed locally or in CI.
    { name: "phone", use: { ...devices["Pixel 7"], channel: "chrome" } },
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], channel: "chrome", viewport: { width: 1280, height: 900 } },
    },
    ...crossBrowser,
  ],
  webServer: {
    command: `npx next start -H 127.0.0.1 -p ${PORT}`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 90_000,
  },
});
