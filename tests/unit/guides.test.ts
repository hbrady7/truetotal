import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { GUIDES, guideSources, sourceFor } from "@/lib/guides";
import { fleschKincaidGrade } from "@/lib/letters/readability";
import { LETTERS, SCRIPTS } from "@/lib/letters/library";

const plain = (s: string) => s.replace(/\*\*([^*]+)\*\*/g, "$1").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");

function textOf(guide: (typeof GUIDES)[number]): string[] {
  return [...guide.summary, ...guide.blocks.flatMap((b) => (b.type === "p" ? [b.text] : b.type === "h2" ? [] : b.items))].map(plain);
}

function linksOf(guide: (typeof GUIDES)[number]): string[] {
  const all = [...guide.summary, ...guide.blocks.flatMap((b) => (b.type === "p" || b.type === "h2" ? [b.text] : b.items))];
  return [...all.flatMap((t) => [...t.matchAll(/\]\(([^)]+)\)/g)].map((m) => m[1]!)), ...(guide.tool ? [guide.tool.href] : [])];
}

// Pages that exist: every page.tsx under app, plus each guide and state.
function routeExists(href: string): boolean {
  const [pathname, query] = href.split("?");
  if (pathname === "/letters" && query) {
    const [key, value] = query.split("=");
    if (key === "template") return LETTERS.some((l) => l.id === value);
    if (key === "script") return SCRIPTS.some((s) => s.id === value);
    return false;
  }
  if (/^\/guides\/[a-z0-9-]+$/.test(pathname!)) return GUIDES.some((g) => g.slug === pathname!.slice(8));
  if (/^\/states\/[a-z]{2}$/.test(pathname!)) return true;
  const dir = path.join("app", ...pathname!.split("/").filter(Boolean));
  return existsSync(path.join(dir, "page.tsx"));
}

describe("guides", () => {
  it("cover every topic in C.11", () => {
    expect(GUIDES).toHaveLength(19);
    expect(new Set(GUIDES.map((g) => g.slug)).size).toBe(19);
  });

  it("read at an 8th-grade level or below", () => {
    for (const guide of GUIDES) {
      const grade = fleschKincaidGrade(textOf(guide).map((t) => (/[.?!:]$/.test(t) ? t : `${t}.`)).join("\n"));
      expect(grade, guide.slug).toBeLessThanOrEqual(8);
    }
  });

  it("cite verified, dated sources for every guide and deadline", () => {
    for (const guide of GUIDES) {
      const sources = guideSources(guide);
      expect(sources.length, guide.slug).toBeGreaterThan(0);
      expect(sources).toHaveLength(guide.sources.length);
      for (const s of sources) expect(s.checked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      for (const d of guide.deadlines) {
        expect(sourceFor(d.source), `${guide.slug}: ${d.label}`).toBeDefined();
        expect(guide.sources, `${guide.slug} should list the source for "${d.label}"`).toContain(d.source);
      }
      expect(guide.reviewed).toMatch(/^2026-\d{2}-\d{2}$/);
    }
  });

  it("only link to pages, letters and scripts that exist", () => {
    for (const guide of GUIDES) for (const href of linksOf(guide)) if (href.startsWith("/")) expect(routeExists(href), `${guide.slug}: ${href}`).toBe(true);
  });

  it("never make claims we've ruled out", () => {
    const banned = /hipaa[- ]compliant|ai lawyer|guarantee|up to \d+% of (medical )?bills|always save|we will save/i;
    for (const guide of GUIDES) for (const t of textOf(guide)) expect(t, guide.slug).not.toMatch(banned);
  });

  it("are generated from content/guides", () => {
    expect(readdirSync(path.join("content", "guides")).filter((f) => f.endsWith(".md"))).toHaveLength(GUIDES.length);
  });
});
