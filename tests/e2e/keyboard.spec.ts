import { expect, type Page, test } from "@playwright/test";

test.describe.configure({ timeout: 120_000 });

/** Presses Tab until a control with matching text has focus, like a keyboard user moving through the page. */
async function tabTo(page: Page, name: RegExp, max = 400) {
  for (let i = 0; i < max; i += 1) {
    await page.keyboard.press("Tab");
    const label = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || !el.matches("a, button, input, select, textarea, summary")) return "";
      const aria = el.getAttribute("aria-label");
      if (aria) return aria;
      if (el.matches("input, select, textarea")) {
        return ((el.id ? document.querySelector(`label[for="${el.id}"]`)?.textContent : null) ?? el.closest("label")?.textContent ?? "").trim();
      }
      return el.innerText.trim();
    });
    if (name.test(label)) return;
  }
  throw new Error(`Couldn't reach ${name} with the Tab key`);
}

test("a keyboard-only user can check the sample bill and download a letter", async ({ page }) => {
  await page.goto("/check");
  await tabTo(page, /Try a sample bill/);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Check what we read" })).toBeVisible({ timeout: 30_000 });
  // Moving to a new step puts focus on its heading.
  await expect(page.getByRole("heading", { level: 1, name: "Check what we read" })).toBeFocused();

  await tabTo(page, /^This looks right, continue$/);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "A few questions" })).toBeFocused();

  // Answer a question with the arrow keys.
  await tabTo(page, /No insurance|employer|job|Medicare/i);
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("input[type=radio]:checked").first()).toBeFocused();

  await tabTo(page, /^See what we found$/);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "What we found" })).toBeFocused({ timeout: 30_000 });

  await tabTo(page, /^See your plan and letters/);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Take action" })).toBeFocused({ timeout: 30_000 });

  await tabTo(page, /^Download the PDF$/);
  const downloading = page.waitForEvent("download");
  await page.keyboard.press("Enter");
  expect((await downloading).suggestedFilename()).toMatch(/\.pdf$/);
});
