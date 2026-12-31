import { expect, type Page, test } from "@playwright/test";

// The spec's responsiveness budget: Interaction to Next Paint under 200 ms on a mid-range phone.
// Chrome's Event Timing API measures each tap from input to the next paint; the CPU runs 4x
// slower, Lighthouse's standard setting for a mid-range phone.
const BUDGET_MS = 200;
test.describe.configure({ timeout: 180_000 });

async function slowCpu(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
}

/** Records every interaction's duration (tap or key press to the next paint). */
async function watchInteractions(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __interactions: { id: number; name: string; duration: number; target: string }[] };
    w.__interactions = [];
    new PerformanceObserver((list) => {
      // interactionId groups the events of one tap; TypeScript's DOM types don't list it yet.
      for (const e of list.getEntries() as (PerformanceEventTiming & { interactionId?: number })[]) {
        if (!e.interactionId) continue;
        w.__interactions.push({ id: e.interactionId, name: e.name, duration: e.duration, target: (e.target as HTMLElement | null)?.textContent?.trim().slice(0, 50) ?? "" });
      }
    }).observe({ type: "event", durationThreshold: 16, buffered: true } as PerformanceObserverInit);
  });
}

/** The slowest interaction so far, per interaction (an interaction can have several events). */
async function slowest(page: Page) {
  // Let the last paint land so its entry is recorded.
  await page.waitForTimeout(500);
  return page.evaluate(() => {
    const w = window as unknown as { __interactions: { id: number; name: string; duration: number; target: string }[] };
    const byId = new Map<number, { duration: number; label: string }>();
    for (const e of w.__interactions) {
      const prev = byId.get(e.id);
      if (!prev || e.duration > prev.duration) byId.set(e.id, { duration: e.duration, label: `${e.name} on "${e.target}"` });
    }
    return [...byId.values()].sort((a, b) => b.duration - a.duration);
  });
}

test("taps respond within 200 ms through the whole checker", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "phone", "Measured once, on a phone-sized screen.");
  await watchInteractions(page);
  await page.goto("/check?sample=1");
  await expect(page.getByRole("heading", { level: 1, name: "Check what we read" })).toBeVisible({ timeout: 30_000 });
  await slowCpu(page);

  await page.getByRole("button", { name: /^I don't recognize this/ }).first().click();
  await page.getByRole("button", { name: /^Edit / }).first().click();
  await page.getByRole("button", { name: "Done" }).first().click();
  await page.getByRole("button", { name: "This looks right, continue" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "A few questions" })).toBeVisible({ timeout: 30_000 });
  await page.getByRole("radio").first().click();
  await page.getByRole("button", { name: "See what we found", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "What we found" })).toBeVisible({ timeout: 30_000 });
  await page.getByText("Rule and sources").first().click();
  await page.getByRole("button", { name: /See your plan and letters/ }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Take action" })).toBeVisible({ timeout: 30_000 });
  await page.getByLabel("Letter", { exact: true }).selectOption({ index: 1 });
  await page.getByLabel("Your full name").fill("Sam Example");

  const measured = await slowest(page);
  console.log("Slowest interactions:", measured.slice(0, 5).map((m) => `${Math.round(m.duration)} ms ${m.label}`).join("; "));
  expect(measured.length).toBeGreaterThan(5);
  expect(measured.filter((m) => m.duration > BUDGET_MS).map((m) => `${Math.round(m.duration)} ms: ${m.label}`)).toEqual([]);
});

test("taps respond within 200 ms on the home page and tools", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "phone", "Measured once, on a phone-sized screen.");
  await watchInteractions(page);
  await page.goto("/");
  await slowCpu(page);
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("button", { name: /Close|Menu/ }).first().click();
  await page.goto("/tools/financial-help");
  await page.getByLabel("How many people are in your household?").pressSequentially("4");
  await page.getByLabel("What's your household's yearly income before taxes?").pressSequentially("40000");
  await page.goto("/tools/surprise-bill");
  await page.getByRole("radio", { name: "Plan from a job or bought myself" }).click();
  await page.getByRole("radio", { name: "Emergency care" }).click();

  const measured = await slowest(page);
  console.log("Slowest interactions:", measured.slice(0, 5).map((m) => `${Math.round(m.duration)} ms ${m.label}`).join("; "));
  expect(measured.filter((m) => m.duration > BUDGET_MS).map((m) => `${Math.round(m.duration)} ms: ${m.label}`)).toEqual([]);
});
