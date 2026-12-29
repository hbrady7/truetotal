import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import path from "node:path";

export const SAMPLE = path.join(process.cwd(), "public", "samples", "sample-bill.pdf");
export const SAMPLE_PHOTO = path.join(process.cwd(), "tests", "fixtures", "photos", "sample-bill-photo.jpg");
export const BLURRY_PHOTO = path.join(process.cwd(), "tests", "fixtures", "photos", "sample-bill-blurry.jpg");

/** The "Choose a file" input (PDFs and photos); the camera input only takes photos. */
export const fileInput = (page: Page) => page.locator('input[type=file][accept*="pdf"]');
export const cameraInput = (page: Page) => page.locator("input[type=file][capture]");
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];

export async function expectNoSeriousA11yIssues(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const serious = results.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
  expect(serious).toEqual([]);
}

export async function uploadSample(page: Page) {
  await page.goto("/check");
  await expect(page.getByRole("heading", { level: 1, name: "Add your bill" })).toBeVisible();
  await fileInput(page).setInputFiles(SAMPLE);
  await expect(page.getByRole("heading", { level: 1, name: "Check what we read" })).toBeVisible({ timeout: 30_000 });
}
