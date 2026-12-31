import { expect, test } from "@playwright/test";
import { fleschKincaidGrade } from "../../src/lib/letters/readability";
import { STATE_CODES } from "../../src/lib/states/schema";
import { PAGES } from "./pages";

// Every state page, not just the samples the other page checks visit.
const ALL_PAGES = [...new Set([...PAGES, ...STATE_CODES.map((c) => `/states/${c.toLowerCase()}`)])];

test.describe.configure({ timeout: 180_000 });

// Official source titles and agency names can't be simplified, so lists marked data-citations are left out.
test("page copy reads at an 8th-grade level or below", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Copy is the same on every screen size.");
  const tooHard: string[] = [];
  for (const path of ALL_PAGES) {
    await page.goto(path);
    const texts = await page.locator("main").evaluate((main) =>
      [...main.querySelectorAll("p, li")]
        .filter((el) => !el.closest("[data-citations], nav, table, code") && !el.querySelector("p, li"))
        .map((el) => (el as HTMLElement).innerText.trim())
        .filter((t) => t.split(/\s+/).length >= 4),
    );
    const grade = fleschKincaidGrade(texts.map((t) => (/[.?!:]$/.test(t) ? t : `${t}.`)).join("\n"));
    if (grade > 8) tooHard.push(`${path} (grade ${grade.toFixed(1)})`);
  }
  expect(tooHard).toEqual([]);
});
