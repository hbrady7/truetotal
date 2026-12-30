import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { expectNoSeriousA11yIssues } from "./helpers";

// Unlocking runs 600,000 rounds of PBKDF2 on purpose, so allow a little time.
test.describe.configure({ timeout: 90_000 });

async function checkSample(page: Page) {
  await page.goto("/check?sample=1");
  await page.getByRole("button", { name: "This looks right, continue" }).click({ timeout: 30_000 });
  await expect(page.getByRole("heading", { level: 1, name: "A few questions" })).toBeVisible();
}

async function saveCase(page: Page, options: { name?: string; passcode?: string } = {}) {
  await page.getByRole("button", { name: "Save it on this device" }).click();
  const form = page.getByRole("form", { name: "Save this check on this device" });
  const name = form.getByLabel("Name");
  await expect(name).toHaveValue("Example Hospital, Oct 14, 2026");
  if (options.name) await name.fill(options.name);
  if (options.passcode) {
    await form.getByLabel("Lock it with a passcode").check();
    await expect(form).toContainText("If you forget the passcode, no one can open the case, including you.");
    await form.getByLabel("Passcode", { exact: true }).fill(options.passcode);
    await form.getByLabel("Type it again").fill(options.passcode);
  }
  await form.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(/Saved on this device as/)).toBeVisible({ timeout: 30_000 });
}

test("saves a case on this device, keeps notes and a timeline, and opens it again", async ({ page }) => {
  await checkSample(page);
  await saveCase(page, { name: "My ER bill" });
  expect(new URL(page.url()).searchParams.get("case")).toMatch(/^case_/);

  await page.goto("/cases");
  const item = page.getByRole("listitem").filter({ hasText: "My ER bill" });
  await expect(item).toContainText("$4,182.50 due");
  await expectNoSeriousA11yIssues(page);
  await item.getByRole("button", { name: /Details/ }).click();
  await item.getByLabel("What happened").selectOption("call");
  await item.getByLabel("Details").fill("Asked billing for an itemized bill");
  await item.getByRole("button", { name: "Add", exact: true }).click();
  await expect(item).toContainText("Phone call: Asked billing for an itemized bill");
  await item.getByRole("textbox", { name: "Notes" }).fill("Reference number 12345");
  await expect(item.getByRole("status")).toHaveText("Saving…");
  await expect(item.getByRole("status")).toHaveText("Saved.");
  await expectNoSeriousA11yIssues(page);

  await page.reload();
  const again = page.getByRole("listitem").filter({ hasText: "My ER bill" });
  await again.getByRole("button", { name: /Details/ }).click();
  await expect(again).toContainText("Asked billing for an itemized bill");
  await expect(again.getByRole("textbox", { name: "Notes" })).toHaveValue("Reference number 12345");

  await again.getByRole("link", { name: /Open/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "What we found" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Saved on this device as")).toContainText("My ER bill");
});

test("locks a case with a passcode; the wrong passcode can't open it", async ({ page }) => {
  await checkSample(page);
  await saveCase(page, { name: "Locked bill", passcode: "blue kettle 42" });
  const url = page.url();

  await page.goto("/cases");
  // The list item itself, since its text changes once it's unlocked.
  const item = page.getByRole("list", { name: "Saved cases" }).getByRole("listitem").first();
  await expect(item).toContainText("Locked case");
  await expect(item).toContainText("Locked with a passcode");
  await expect(page.getByText("Locked bill")).toHaveCount(0);
  await item.getByRole("button", { name: /Unlock/ }).click();
  await item.getByLabel("Passcode").fill("wrong passcode");
  await item.getByRole("button", { name: "Unlock", exact: true }).click();
  await expect(item.getByRole("alert")).toContainText("doesn't open this case");
  await item.getByLabel("Passcode").fill("blue kettle 42");
  await item.getByRole("button", { name: "Unlock", exact: true }).click();
  await expect(item.getByRole("heading", { level: 2, name: "Locked bill" })).toBeVisible({ timeout: 30_000 });

  // Opening the link asks for the passcode too.
  await page.goto(url);
  await expect(page.getByRole("heading", { name: "This case is locked" })).toBeVisible();
  await page.getByLabel("Passcode").fill("blue kettle 42");
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "What we found" })).toBeVisible({ timeout: 30_000 });
});

test("exports a case, deletes it, imports it back, then deletes everything", async ({ page }) => {
  await checkSample(page);
  await saveCase(page, { name: "Export me" });
  await page.goto("/cases");
  const item = page.getByRole("listitem").filter({ hasText: "Export me" });
  const downloading = page.waitForEvent("download");
  await item.getByRole("button", { name: /^Export/ }).click();
  const file = await downloading;
  expect(file.suggestedFilename()).toBe("export-me.truetotal.json");
  const path = await file.path();
  const json = JSON.parse(readFileSync(path, "utf8"));
  expect(json).toMatchObject({ format: "truetotal-case-file", locked: false });
  await expect(page.getByRole("status").first()).toContainText("It isn't locked");

  await item.getByRole("button", { name: /Details/ }).click();
  await item.getByRole("button", { name: "Delete this case" }).click();
  await item.getByRole("button", { name: "Delete it" }).click();
  await expect(page.getByText("No saved cases on this device")).toBeVisible();

  await page.locator('input[type=file][accept*="json"]').setInputFiles(path);
  await expect(page.getByRole("listitem").filter({ hasText: "Export me" })).toBeVisible();
  await page.locator('input[type=file][accept*="json"]').setInputFiles({ name: "junk.json", mimeType: "application/json", buffer: Buffer.from("{}") });
  await expect(page.getByText("isn't a TrueTotal case file")).toBeVisible();

  await page.getByRole("button", { name: "Delete everything" }).click();
  await page.getByRole("button", { name: "Delete everything" }).click();
  await expect(page.getByText("No saved cases on this device")).toBeVisible();
  await expect(page.getByText("Deleted everything this site kept in this browser.")).toBeVisible();
});
