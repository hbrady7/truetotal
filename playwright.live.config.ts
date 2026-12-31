import { defineConfig, devices } from "@playwright/test";

// Checks a running site instead of a local build: the daily health check and the weekly
// accessibility pass. LIVE_URL is the site to check (the production site after launch).
const LIVE_URL = process.env.LIVE_URL ?? "https://truetotal.vercel.app";

export default defineConfig({
  testDir: "tests",
  testMatch: process.env.LIVE_TESTS === "a11y" ? /e2e\/a11y\.spec\.ts$/ : /live\/.*\.spec\.ts$/,
  retries: 1,
  workers: 2,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  timeout: 90_000,
  use: { baseURL: LIVE_URL, trace: "retain-on-failure" },
  projects: [
    { name: "phone", use: { ...devices["Pixel 7"], channel: "chrome" } },
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel: "chrome", viewport: { width: 1280, height: 900 } } },
  ],
});
