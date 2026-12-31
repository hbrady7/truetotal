import { expect, test } from "@playwright/test";
import { PAGES } from "./pages";

test("home page shows the headline and the main actions", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Check your medical bill");
  await expect(page.getByRole("link", { name: "Check my bill" }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Try a sample bill" }).first()).toBeVisible();
  await expect(page.getByRole("table")).toContainText("Amount due");
});

test("every page has one h1, a title, and can be indexed", async ({ page }) => {
  test.setTimeout(120_000);
  for (const path of PAGES) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(200);
    await expect(page.locator("h1"), path).toHaveCount(1);
    expect(await page.title(), path).toMatch(/TrueTotal/);
    expect(response?.headers()["x-robots-tag"], path).toBeUndefined();
    await expect(page.locator('meta[name="robots"][content*="noindex"]'), path).toHaveCount(0);
  }
});

test("robots.txt lists the sitemap, and the sitemap lists every guide and state", async ({ request }) => {
  expect(await (await request.get("/robots.txt")).text()).toContain("Sitemap: https://truetotal.vercel.app/sitemap.xml");
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("<loc>https://truetotal.vercel.app/check</loc>");
  expect(sitemap).toContain("<loc>https://truetotal.vercel.app/guides/surprise-bills</loc>");
  expect((sitemap.match(/\/states\/[a-z]{2}</g) ?? []).length).toBe(51);
});

test("security headers allow only this site", async ({ request }) => {
  const response = await request.get("/");
  const headers = response.headers();
  const csp = headers["content-security-policy"] ?? "";
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).not.toMatch(/https?:\/\//);
  expect(headers["referrer-policy"]).toBe("no-referrer");
  expect(headers["permissions-policy"]).toContain("camera=(self)");
  expect(headers["x-content-type-options"]).toBe("nosniff");
});

test("every internal link points to a page that exists", async ({ page, request }) => {
  test.setTimeout(180_000);
  const seen = new Set<string>();
  for (const path of PAGES) {
    await page.goto(path);
    const hrefs = await page.locator("a[href^='/']").evaluateAll((links) =>
      links.map((link) => (link as HTMLAnchorElement).getAttribute("href") ?? ""),
    );
    for (const href of hrefs) seen.add(href.split("#")[0]!.split("?")[0]!);
  }
  for (const href of seen) {
    if (!href) continue;
    const response = await request.get(href);
    expect(response.status(), `${href} should load`).toBe(200);
  }
});

test("the skip link moves focus to the main content", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to main content" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("main#main")).toBeFocused();
});

test("the phone menu opens and closes with the keyboard", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "phone", "The menu button only shows on small screens.");
  await page.goto("/");
  const button = page.getByRole("button", { name: "Menu" });
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(button).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Menu" })).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByRole("button", { name: "Menu" })).toBeFocused();
});

test("the web app manifest and service worker are served", async ({ request }) => {
  const manifest = await request.get("/manifest.webmanifest");
  expect(manifest.status()).toBe(200);
  const json = await manifest.json();
  expect(json.short_name).toBe("TrueTotal");
  const sw = await request.get("/sw.js");
  expect(sw.status()).toBe(200);
  expect(sw.headers()["cache-control"]).toContain("no-cache");
});
