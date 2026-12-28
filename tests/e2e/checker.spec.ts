import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import path from "node:path";

const SAMPLE = path.join(process.cwd(), "public", "samples", "sample-bill.pdf");
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];

async function expectNoSeriousA11yIssues(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const serious = results.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
  expect(serious).toEqual([]);
}

async function uploadSample(page: Page) {
  await page.goto("/check");
  await expect(page.getByRole("heading", { level: 1, name: "Add your bill" })).toBeVisible();
  await page.locator("input[type=file]").setInputFiles(SAMPLE);
  await expect(page.getByRole("heading", { level: 1, name: "Check what we read" })).toBeVisible({ timeout: 30_000 });
}

const lines = (page: Page) => page.getByRole("list", { name: /^Lines from/ }).locator(":scope > li");

test("reads an uploaded PDF bill on the device and shows every line", async ({ page }) => {
  const apiCalls: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/")) apiCalls.push(request.url());
  });
  await uploadSample(page);
  await expect(lines(page)).toHaveCount(12);
  await expect(page.getByText("Example Hospital").first()).toBeVisible();
  const totals = page.getByRole("list", { name: "Totals check" });
  await expect(totals).toContainText("The charges add up to the total on the bill ($4,182.50).");
  // On-device reading never calls the server.
  expect(apiCalls).toEqual([]);
  await expectNoSeriousA11yIssues(page);
});

test("the sample bill link loads the made-up bill", async ({ page }) => {
  await page.goto("/check?sample=1");
  await expect(page.getByRole("heading", { level: 1, name: "Check what we read" })).toBeVisible({ timeout: 30_000 });
  await expect(lines(page)).toHaveCount(12);
});

test("editing a line updates the totals check, and a deleted line can be restored", async ({ page }) => {
  await uploadSample(page);
  const ekg = lines(page).filter({ hasText: "EKG TRACING ONLY" });
  await ekg.getByRole("button", { name: /^Edit/ }).click();
  const amount = page.getByLabel("Amount in dollars");
  await expect(page.getByLabel("Date of service")).toBeFocused();
  await amount.fill("290.00");
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("list", { name: "Totals check" })).toContainText("That's a $100.00 difference.");
  await expect(ekg.getByRole("button", { name: /^Edit/ })).toBeFocused();

  const xray = lines(page).filter({ hasText: "XR CHEST 2 VIEWS" });
  await xray.getByRole("button", { name: /^Delete/ }).click();
  await expect(lines(page)).toHaveCount(11);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(lines(page)).toHaveCount(12);
});

test("a charge can be marked as not recognized", async ({ page }) => {
  await uploadSample(page);
  const kit = lines(page).filter({ hasText: "IV START KIT" });
  const toggle = kit.getByRole("button", { name: /I don't recognize this/ });
  await toggle.click();
  await expect(kit).toContainText("You marked this as a charge you don't recognize.");
  await expect(kit.getByRole("button", { name: /I recognize this after all/ })).toHaveAttribute("aria-pressed", "true");
});

test("lines can be typed in by hand", async ({ page }) => {
  await page.goto("/check");
  await page.getByRole("button", { name: "Type it in" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Check what we read" })).toBeVisible();
  await page.getByLabel("Date of service").fill("2026-03-14");
  await page.getByLabel("Code and modifiers").fill("85025");
  await page.getByLabel("Description, as printed on the bill").fill("Blood count");
  await page.getByLabel("Amount in dollars").fill("186");
  await page.getByRole("button", { name: "Done" }).click();
  await expect(lines(page).first()).toContainText("Blood count");
  await expect(lines(page).first()).toContainText("$186.00");
  await expect(lines(page).first()).toContainText("March 14, 2026");
  await expectNoSeriousA11yIssues(page);
});

test("pasted text from a billing website is read into lines", async ({ page }) => {
  await page.goto("/check");
  await page.getByRole("button", { name: "Paste text" }).click();
  await page.getByLabel("Paste the text of your bill").fill(
    [
      "Statement Date: 04/12/2026",
      "Date\tCode\tDescription\tQty\tCharges",
      "03/14/2026\t99283\tER VISIT LEVEL 3\t1\t980.00",
      "03/14/2026\t85025\tCBC WITH DIFF\t1\t120.00",
      "Total Charges\t\t\t\t1,100.00",
    ].join("\n"),
  );
  await page.getByRole("button", { name: "Read this text" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Check what we read" })).toBeVisible({ timeout: 30_000 });
  await expect(lines(page)).toHaveCount(2);
  await expect(page.getByRole("list", { name: "Totals check" })).toContainText("add up to the total");
});

test("a file that isn't a PDF gets a clear message", async ({ page }) => {
  await page.goto("/check");
  await page.locator("input[type=file]").setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") });
  await expect(page.getByRole("alert").filter({ hasText: "notes.txt" })).toContainText("notes.txt isn't a PDF");
  await expect(page.getByRole("heading", { level: 1, name: "Add your bill" })).toBeVisible();
});

test("the add step has no serious accessibility issues", async ({ page }) => {
  await page.goto("/check");
  await page.getByRole("button", { name: "Paste text" }).click();
  await expectNoSeriousA11yIssues(page);
});

test("the sample bill's results explain what to look at, with no errors", async ({ page }, testInfo) => {
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  await uploadSample(page);
  await page.getByRole("button", { name: "This looks right, continue" }).click();
  const summary = page.getByRole("region", { name: /worth a closer look/ });
  await expect(page.getByRole("heading", { level: 2, name: "We found 2 things worth a closer look" })).toBeVisible({ timeout: 30_000 });
  await expect(summary).toContainText("$542.00");
  await expect(page.getByRole("heading", { level: 3, name: "Listed twice: CBC W AUTO DIFF" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 3, name: "More than one day allows: IV PUSH INITIAL" })).toBeVisible();
  await expect(page.getByRole(testInfo.project.name === "phone" ? "list" : "table", { name: "Your charges compared with what Medicare pays" })).toBeVisible();
  await expect(page.getByText("These are possible issues, not legal or medical advice.")).toBeVisible();
  expect(consoleErrors).toEqual([]);
  await expectNoSeriousA11yIssues(page);
});
