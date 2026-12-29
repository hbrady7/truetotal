import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import { BLURRY_PHOTO, cameraInput, expectNoSeriousA11yIssues, fileInput, SAMPLE_PHOTO } from "./helpers";

const lines = (page: Page) => page.getByRole("list", { name: /^Lines from/ }).locator(":scope > li");

// Photos are read with OCR on the device: the first one also downloads the engine.
test.describe.configure({ timeout: 120_000 });

test("reads a photo of a bill on the device", async ({ page }) => {
  await page.goto("/check");
  await fileInput(page).setInputFiles(SAMPLE_PHOTO);
  await expect(page.getByRole("heading", { level: 1, name: "Check what we read" })).toBeVisible({ timeout: 90_000 });
  await expect(page.getByText("We read this from a photo")).toBeVisible();
  // The sample bill has 12 charges adding up to $4,182.50.
  await expect(lines(page)).toHaveCount(12);
  await expect(page.getByRole("list", { name: "Totals check" })).toContainText("add up to the total");
  await expectNoSeriousA11yIssues(page);
});

test("asks for a retake when a photo is blurry, and can read it anyway", async ({ page }) => {
  await page.goto("/check");
  await fileInput(page).setInputFiles(BLURRY_PHOTO);
  const prompt = page.getByRole("group", { name: "This photo looks blurry" });
  await expect(prompt).toBeVisible({ timeout: 30_000 });
  await expect(prompt).toBeFocused();
  await expect(prompt.getByRole("button", { name: "Retake the photo" })).toBeVisible();
  await expectNoSeriousA11yIssues(page);
  await prompt.getByRole("button", { name: "Read it anyway" }).click();
  await expect(prompt).toBeHidden();
  // A very blurry photo may read few or no lines, but the person always gets somewhere to go next.
  await expect(page.getByRole("heading", { level: 1, name: "Check what we read" })).toBeVisible({ timeout: 90_000 });
});

test("adds a second photo as another page of the same bill", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "phone", "The camera button shows on touch screens");
  await page.goto("/check");
  const camera = page.getByRole("button", { name: "Take a photo" });
  await expect(camera).toBeVisible();
  await cameraInput(page).setInputFiles(SAMPLE_PHOTO);
  await expect(page.getByRole("heading", { level: 1, name: "Check what we read" })).toBeVisible({ timeout: 90_000 });
  await page.getByRole("button", { name: "Back" }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Add your bill" })).toBeVisible();
  await page.getByRole("button", { name: /Add a page/ }).click();
  await cameraInput(page).setInputFiles(SAMPLE_PHOTO);
  await expect(page.getByText("2 pages")).toBeVisible({ timeout: 90_000 });
});

test("reads a scanned PDF (a page with no text layer) from its image", async ({ page }) => {
  const pdf = await PDFDocument.create();
  const image = await pdf.embedJpg(readFileSync(SAMPLE_PHOTO));
  const pageSize = { width: 612, height: (612 * image.height) / image.width };
  pdf.addPage([pageSize.width, pageSize.height]).drawImage(image, { x: 0, y: 0, ...pageSize });
  await page.goto("/check");
  await fileInput(page).setInputFiles({ name: "scanned-bill.pdf", mimeType: "application/pdf", buffer: Buffer.from(await pdf.save()) });
  await expect(page.getByRole("heading", { level: 1, name: "Check what we read" })).toBeVisible({ timeout: 90_000 });
  await expect(page.getByText("This PDF is a scan")).toBeVisible();
  await expect(lines(page)).toHaveCount(12);
});
