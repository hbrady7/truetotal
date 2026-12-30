import { expect, type Page, test } from "@playwright/test";
import type { ClaudeDocument } from "../../src/lib/claude/schema";
import { expectNoSeriousA11yIssues, fileInput, SAMPLE, SAMPLE_PHOTO } from "./helpers";

// These tests pretend the owner added an API key: the health check says the reader is on, and
// /api/read and /api/summary answer with made-up results. Nothing reaches Anthropic.
test.describe.configure({ timeout: 120_000 });
// Playwright can't intercept requests from a page the service worker controls in Safari's engine,
// so these tests run without it (the service worker never handles /api/ requests anyway).
test.use({ serviceWorkers: "block" });

const lines = (page: Page) => page.getByRole("list", { name: /^Lines from/ }).locator(":scope > li");

const nulls = { chargesCents: null, insurancePaymentsCents: null, adjustmentsCents: null, patientPaymentsCents: null, amountDueCents: null };
const claudeLine = (description: string, code: string, amountCents: number) => ({
  page: 1,
  date: "2026-10-14",
  revenueCode: "0300",
  code,
  codeType: "cpt" as const,
  modifiers: [],
  description,
  units: 1,
  amountCents,
  kind: "charge" as const,
  insurancePaidCents: null,
  adjustmentCents: null,
  patientBalanceCents: null,
  confidence: "high" as const,
  unsure: [],
});
const CLAUDE_DOC: ClaudeDocument = {
  kind: "itemized_bill",
  header: {
    provider: "Example Hospital",
    statementDate: "2026-11-02",
    dueDate: null,
    accountNumber: "SAMPLE123456",
    admissionDate: null,
    dischargeDate: null,
    serviceFromDate: "2026-10-14",
    serviceToDate: "2026-10-14",
    insurerName: null,
    totals: { ...nulls, chargesCents: 23100, amountDueCents: 23100 },
  },
  lines: [claudeLine("VENIPUNCTURE", "36415", 4500), { ...claudeLine("CBC W AUTO DIFF", "85025", 18600), unsure: ["amount"] }],
  eob: null,
  notes: [],
};

async function readerOn(page: Page) {
  await page.route("**/api/health", async (route) => {
    // Answer slowly, like a cold start: a file added before the answer must still get the choice.
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.fulfill({ json: { reader: "on", data: {} } });
  });
}

function countCalls(page: Page, path: string) {
  const calls: string[] = [];
  page.on("request", (r) => {
    if (new URL(r.url()).pathname === path) calls.push(r.postData() ?? "");
  });
  return calls;
}

test("with the Claude reader on, the person chooses, and nothing is sent unless they pick Claude", async ({ page }) => {
  await readerOn(page);
  const sent = countCalls(page, "/api/read");
  await page.goto("/check");
  await fileInput(page).setInputFiles(SAMPLE_PHOTO);
  // With the reader on, the add step no longer promises the bill stays on the device.
  await expect(page.getByText("Nothing is sent unless you pick Claude.")).toBeVisible();
  const choice = page.getByRole("group", { name: "How should we read this file?" });
  await expect(choice).toBeVisible();
  await expect(choice).toBeFocused();
  await expect(choice).toContainText("sample-bill-photo.jpg");
  // Claude is recommended for photos, but nothing is chosen for the person.
  await expect(choice.getByText("Recommended for this file").and(page.locator(":not([aria-hidden])"))).toHaveCount(1);
  await expect(choice.getByRole("button", { name: "Read with Claude (more accurate for photos)" })).toBeVisible();
  await expect(choice).toContainText("deletes what it receives within 30 days");
  await expectNoSeriousA11yIssues(page);
  await choice.getByRole("button", { name: "Read privately on this device" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Check what we read" })).toBeVisible({ timeout: 90_000 });
  await expect(lines(page)).toHaveCount(12);
  expect(sent).toEqual([]);
});

test("reads with Claude when chosen, marking doubtful values", async ({ page }) => {
  await readerOn(page);
  const sent = countCalls(page, "/api/read");
  await page.route("**/api/read", (route) => route.fulfill({ json: { document: CLAUDE_DOC, model: "claude-opus-5-6" } }));
  await page.goto("/check");
  await fileInput(page).setInputFiles(SAMPLE_PHOTO);
  await page.getByRole("button", { name: "Read with Claude (more accurate for photos)" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Check what we read" })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText("Claude read this document")).toBeVisible();
  await expect(lines(page)).toHaveCount(2);
  await expect(lines(page).nth(1)).toContainText("Check this");
  // One request: a JPEG of the page, well under the size limit, and no file name.
  expect(sent).toHaveLength(1);
  const body = JSON.parse(sent[0]!) as { pages: { type: string; mediaType: string; data: string }[] };
  expect(body.pages).toHaveLength(1);
  expect(body.pages[0]).toMatchObject({ type: "image", mediaType: "image/jpeg" });
  expect(sent[0]!.length).toBeLessThan(4_400_000);
  expect(sent[0]).not.toContain("sample-bill-photo");
});

test("falls back to reading on the device when Claude can't help", async ({ page }) => {
  await readerOn(page);
  await page.route("**/api/read", (route) => route.fulfill({ status: 503, json: { error: "reader_unavailable" } }));
  await page.goto("/check");
  await fileInput(page).setInputFiles(SAMPLE_PHOTO);
  await page.getByRole("button", { name: "Read with Claude (more accurate for photos)" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Check what we read" })).toBeVisible({ timeout: 90_000 });
  await expect(page.getByText("Claude couldn't read this just now, so we read it on this device instead.")).toBeVisible();
  await expect(lines(page)).toHaveCount(12);
  // A gentle note, not an error.
  await expect(page.getByRole("alert").filter({ hasText: /went wrong|couldn't/i })).toHaveCount(0);
});

test("recommends on-device reading for a PDF and sends a text PDF as text", async ({ page }) => {
  await readerOn(page);
  const sent = countCalls(page, "/api/read");
  await page.route("**/api/read", (route) => route.fulfill({ json: { document: CLAUDE_DOC, model: "claude-opus-5-6" } }));
  await page.goto("/check");
  await fileInput(page).setInputFiles(SAMPLE);
  const choice = page.getByRole("group", { name: /How should we read/ });
  const device = choice.locator("div", { has: page.getByRole("button", { name: "Read privately on this device" }) }).last();
  await expect(device.getByText("Recommended for this file")).toBeVisible();
  await choice.getByRole("button", { name: /Read with Claude/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Check what we read" })).toBeVisible({ timeout: 60_000 });
  const body = JSON.parse(sent[0]!) as { pages: { type: string; text?: string }[] };
  expect(body.pages[0]!.type).toBe("text");
  expect(body.pages[0]!.text).toContain("VENIPUNCTURE");
});

test("offers a Claude summary on the results page, sending findings only", async ({ page }) => {
  await readerOn(page);
  const sent = countCalls(page, "/api/summary");
  await page.route("**/api/summary", (route) => route.fulfill({ json: { summary: "Two charges may be worth a closer look." } }));
  await page.goto("/check?sample=1");
  await page.getByRole("button", { name: "This looks right, continue" }).click({ timeout: 30_000 });
  await page.getByRole("button", { name: "See what we found", exact: true }).click();
  await page.getByRole("button", { name: "Write a summary with Claude" }).click();
  await expect(page.getByText("Two charges may be worth a closer look.")).toBeVisible();
  expect(sent).toHaveLength(1);
  expect(sent[0]).not.toContain("SAMPLE123456");
  expect(sent[0]).toContain("Listed twice");
});

test("without a key, the health check says off and the checker reads on the device", async ({ page, request }) => {
  const health = await (await request.get("/api/health")).json();
  expect(health.reader).toBe("off");
  expect(Object.keys(health.data)).toContain("ncci-ptp");
  const read = await request.post("/api/read", { data: { pages: [] }, headers: { origin: "http://evil.example" } });
  expect(read.status()).toBe(403);
  await page.goto("/check");
  await fileInput(page).setInputFiles(SAMPLE);
  await expect(page.getByRole("heading", { level: 1, name: "Check what we read" })).toBeVisible({ timeout: 30_000 });
});
