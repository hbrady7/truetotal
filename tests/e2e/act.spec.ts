import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { expectNoSeriousA11yIssues, uploadSample } from "./helpers";

async function toResults(page: Page) {
  await uploadSample(page);
  await page.getByRole("button", { name: "This looks right, continue" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "A few questions" })).toBeVisible();
}

async function seeResults(page: Page) {
  await page.getByRole("button", { name: "See what we found", exact: true }).click();
  await expect(page.getByRole("heading", { level: 2, name: /worth a closer look/ })).toBeVisible({ timeout: 30_000 });
}

test("the plan and a filled-in letter come from the checked bill, and the letter downloads as a PDF", async ({ page }) => {
  await toResults(page);
  await seeResults(page);
  await page.getByRole("button", { name: "See your plan and letters" }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Take action" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 3, name: "Dispute billing errors" })).toBeVisible({ timeout: 30_000 });

  const letter = page.getByRole("region", { name: "Your letter" });
  await expect(letter).toContainText("Example Hospital");
  await expect(letter).toContainText("Listed twice: CBC W AUTO DIFF");
  await expect(letter).toContainText("[Your full name]");
  await page.getByLabel("Your full name").fill("Sam Example");
  await page.getByLabel("Your mailing address").fill("1 Example Lane\nAnytown, OH 45000");
  await page.getByLabel("Their mailing address").fill("Billing Office\n100 Sample Street\nAnytown, OH 45000");
  await expect(letter).toContainText("Sam Example");
  await expect(page.getByText("Everything is filled in.")).toBeVisible();

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download the PDF" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("billing-error-dispute.pdf");
  const bytes = readFileSync((await file.path())!);
  expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
  await expectNoSeriousA11yIssues(page);
});

test("a finding's button opens its letter", async ({ page }) => {
  await toResults(page);
  await seeResults(page);
  const card = page.getByRole("article").filter({ has: page.getByRole("heading", { level: 3, name: "Listed twice: CBC W AUTO DIFF" }) });
  await card.getByRole("button", { name: "Create the letter" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Write a letter" })).toBeFocused({ timeout: 30_000 });
  await expect(page.getByLabel("Letter", { exact: true })).toHaveValue("billing-error-dispute");
});

test("deadlines download as calendar reminders, and the report downloads as a PDF", async ({ page }) => {
  await toResults(page);
  await page.getByRole("radio", { name: "No insurance, or I paid without using it" }).check();
  await page.getByRole("group", { name: "Did you get a written Good Faith Estimate before your care?" }).getByRole("radio", { name: "Yes" }).check();
  await page.getByLabel("What was the estimate's total for this provider?").fill("2,500");
  await page.getByLabel("When did you get the first bill for this care?").fill("2026-11-02");
  await seeResults(page);
  await expect(page.getByRole("heading", { level: 3, name: "Your bill is at least $400 more than your Good Faith Estimate" })).toBeVisible();
  await page.getByRole("button", { name: "See your plan and letters" }).first().click();
  await expect(page.getByText("Start a Good Faith Estimate dispute by March 2, 2027").first()).toBeVisible({ timeout: 30_000 });

  const ics = page.waitForEvent("download");
  await page.getByRole("button", { name: "Add all deadlines to my calendar" }).click();
  const calendar = readFileSync((await (await ics).path())!, "utf8");
  expect(calendar).toContain("BEGIN:VCALENDAR");
  expect(calendar).toContain("DTSTART;VALUE=DATE:20270302");

  const report = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download the report (PDF)" }).click();
  expect((await report).suggestedFilename()).toBe("bill-check-report.pdf");
});

test("the letters page works without a bill, starts at a linked letter and lists state contacts", async ({ page }) => {
  await page.goto("/letters?template=debt-validation");
  await expect(page.getByRole("heading", { level: 1, name: "Letters and phone scripts" })).toBeVisible();
  await expect(page.getByLabel("Letter", { exact: true })).toHaveValue("debt-validation");
  await page.getByLabel("Collection agency").fill("Example Collections");
  await expect(page.getByRole("region", { name: "Your letter" })).toContainText("Example Collections");
  await page.getByLabel("Your state").selectOption("MN");
  await expect(page.getByText(/Minnesota Department of Commerce/)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("link", { name: "Their complaint page" }).first()).toBeVisible();
  await expectNoSeriousA11yIssues(page);
});
