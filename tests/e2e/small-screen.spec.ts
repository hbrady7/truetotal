import { expect, type Page, test } from "@playwright/test";
import { PAGES } from "./pages";

// The narrowest phones in common use (an older iPhone SE with larger text is about this wide).
test.use({ viewport: { width: 320, height: 640 } });
test.describe.configure({ timeout: 180_000 });

async function sideScroll(page: Page) {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const over = document.documentElement.scrollWidth - width;
    if (over <= 0) return null;
    // Name the widest element, to make a failure easy to fix.
    const culprit = [...document.querySelectorAll("body *")]
      .map((el) => ({ el, right: el.getBoundingClientRect().right }))
      .filter(({ right }) => right > width + 1)
      .sort((a, b) => b.right - a.right)[0];
    return `${over}px too wide${culprit ? ` (${culprit.el.tagName.toLowerCase()}.${String(culprit.el.className).slice(0, 60)})` : ""}`;
  });
}

test("no page scrolls sideways on a 320px-wide phone", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "phone", "One small-screen pass is enough.");
  const problems: string[] = [];
  for (const path of PAGES) {
    await page.goto(path);
    const problem = await sideScroll(page);
    if (problem) problems.push(`${path}: ${problem}`);
  }
  expect(problems).toEqual([]);
});

test("every checker step fits a 320px-wide phone", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "phone", "One small-screen pass is enough.");
  const problems: string[] = [];
  const check = async (step: string) => {
    const problem = await sideScroll(page);
    if (problem) problems.push(`${step}: ${problem}`);
  };
  await page.goto("/check?sample=1");
  await expect(page.getByRole("heading", { level: 1, name: "Check what we read" })).toBeVisible({ timeout: 30_000 });
  await check("review");
  await page.getByRole("button", { name: /^Edit / }).first().click();
  await check("review, editing a line");
  await page.getByRole("button", { name: "This looks right, continue" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "A few questions" })).toBeVisible();
  await check("questions");
  await page.getByRole("button", { name: "See what we found", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "What we found" })).toBeVisible({ timeout: 30_000 });
  await check("results");
  await page.getByRole("button", { name: /See your plan and letters/ }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Take action" })).toBeVisible({ timeout: 30_000 });
  await check("take action");
  expect(problems).toEqual([]);
});
