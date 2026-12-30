import { expect, test } from "@playwright/test";
import { fileInput, SAMPLE_PHOTO } from "../e2e/helpers";

// The daily health check: the sample bill goes through the live site on the device, start to
// finish. Weekly (CLAUDE_CHECK=1), and only if the site has the Claude reader on, one sample
// photo is read with Claude too. Nothing here uses real patient data.

test("the site is up and reports its data versions", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.status()).toBe(200);
  const body = (await response.json()) as { reader?: string; data?: Record<string, string> };
  expect(["on", "off"]).toContain(body.reader);
  expect(Object.keys(body.data ?? {})).toEqual(expect.arrayContaining(["ncci-ptp", "mue", "pfs"]));
});

test("the sample bill is read on the device and the findings appear", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/check?sample=1");
  await expect(page.getByRole("heading", { level: 1, name: "Check what we read" })).toBeVisible({ timeout: 45_000 });
  await expect(page.getByRole("list", { name: /^Lines from/ }).locator(":scope > li")).toHaveCount(12);
  await page.getByRole("button", { name: "This looks right, continue" }).click();
  await page.getByRole("button", { name: "See what we found", exact: true }).click();
  await expect(page.getByRole("heading", { level: 2, name: "We found 2 things worth a closer look" })).toBeVisible({ timeout: 45_000 });
  await page.getByRole("button", { name: /See your plan and letters/ }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Take action" })).toBeVisible({ timeout: 45_000 });
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download the PDF" }).click();
  expect((await download).suggestedFilename()).toMatch(/\.pdf$/);
  expect(errors).toEqual([]);
});

test("the Claude reader reads a sample photo (weekly, only when it's on)", async ({ page, request }, testInfo) => {
  test.skip(process.env.CLAUDE_CHECK !== "1" || testInfo.project.name !== "phone", "Weekly, on one screen size.");
  const health = (await (await request.get("/api/health")).json()) as { reader?: string };
  test.skip(health.reader !== "on", "The Claude reader is off.");
  await page.goto("/check");
  await fileInput(page).setInputFiles(SAMPLE_PHOTO);
  await page.getByRole("button", { name: /Read with Claude/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Check what we read" })).toBeVisible({ timeout: 120_000 });
  await expect(page.getByText(/read on this device instead/)).toHaveCount(0);
});
