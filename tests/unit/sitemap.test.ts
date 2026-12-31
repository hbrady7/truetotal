import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { GUIDES } from "@/lib/guides";
import { SITEMAP_PAGES, sitemapEntries } from "@/lib/sitemap";

describe("sitemap", () => {
  it("is empty before launch", () => {
    expect(sitemapEntries("https://example.org", false)).toEqual([]);
  });

  it("lists every public page, guide and state at launch", () => {
    const urls = sitemapEntries("https://example.org", true).map((e) => e.url);
    expect(urls).toContain("https://example.org");
    expect(urls).toContain("https://example.org/tools/codes");
    expect(urls).toContain(`https://example.org/guides/${GUIDES[0]!.slug}`);
    expect(urls).toContain("https://example.org/states/oh");
    expect(urls.filter((u) => u.includes("/states/"))).toHaveLength(51);
    expect(new Set(urls).size).toBe(urls.length);
  });

  it("only lists pages that exist", () => {
    for (const page of SITEMAP_PAGES) expect(existsSync(path.join("app", ...page.split("/").filter(Boolean), "page.tsx")), page).toBe(true);
  });
});
