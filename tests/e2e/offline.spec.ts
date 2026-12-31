import { spawn } from "node:child_process";
import { expect, test } from "@playwright/test";
import { fileInput, SAMPLE } from "./helpers";

test.describe.configure({ timeout: 120_000 });

// Its own server on its own port, so the test can really take the site offline by stopping it.
// (Browser offline emulation also blocks requests that the service worker would answer for
// worker threads, which real offline use doesn't do.)
const PORTS = { phone: 3197, desktop: 3198 } as const;

const up = (url: string) => fetch(url).then((r) => r.status).catch(() => 0);

test("the checker works offline after one visit: read a PDF bill and see results on the device", async ({ page }, testInfo) => {
  const port = PORTS[testInfo.project.name as keyof typeof PORTS] ?? 3199;
  const base = `http://127.0.0.1:${port}`;
  const server = spawn("npx", ["next", "start", "-H", "127.0.0.1", "-p", String(port)], { stdio: "ignore", detached: true });
  try {
    await expect.poll(() => up(`${base}/check`), { timeout: 30_000 }).toBe(200);
    await page.goto(`${base}/check`);
    // Wait for the service worker to take over and to keep the reader files.
    await page.waitForFunction(() => navigator.serviceWorker?.controller !== null, null, { timeout: 30_000 });
    await page.waitForFunction(() => document.documentElement.dataset.offline === "ready", null, { timeout: 45_000 });
  } finally {
    process.kill(-server.pid!, "SIGTERM");
  }
  await expect.poll(() => up(`${base}/check`), { timeout: 15_000 }).toBe(0);

  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Add your bill" })).toBeVisible();
  await fileInput(page).setInputFiles(SAMPLE);
  await expect(page.getByRole("heading", { level: 1, name: "Check what we read" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("list", { name: /^Lines from/ }).locator(":scope > li")).toHaveCount(12);
  await page.getByRole("button", { name: "This looks right, continue" }).click();
  await page.getByRole("button", { name: "See what we found", exact: true }).click();
  await expect(page.getByRole("region", { name: /We found|We didn't find/ })).toBeVisible({ timeout: 30_000 });

  // Letters are made on the device too.
  await page.getByRole("button", { name: "See your plan and letters" }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Take action" })).toBeVisible({ timeout: 30_000 });
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download the PDF" }).click();
  expect((await downloading).suggestedFilename()).toMatch(/\.pdf$/);
});
