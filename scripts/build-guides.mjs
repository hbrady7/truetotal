#!/usr/bin/env node
/**
 * Turns the know-your-rights guides (content/guides/*.md) into
 * src/lib/guides/library.generated.ts. Each guide names its sources by key
 * from src/lib/rules/sources.ts, so every citation comes from the one list of
 * verified, dated sources.
 *
 *   node scripts/build-guides.mjs          write the file
 *   node scripts/build-guides.mjs --check  fail if it's out of date or invalid (run by verify)
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const DIR = path.join("content", "guides");
const OUT = path.join("src", "lib", "guides", "library.generated.ts");
const SOURCE_KEYS = new Set([...readFileSync(path.join("src", "lib", "rules", "sources.ts"), "utf8").matchAll(/^ {2}([a-zA-Z0-9]+): \{/gm)].map((m) => m[1]));
const CATEGORIES = new Set(["bills", "insurance", "help", "debt", "rights"]);

function inlineLinks(text) {
  return [...text.matchAll(/\[([^\]]+)\]\(([^)]+)\)/g)].map((m) => m[2]);
}

/** Paragraphs, "## " headings, "- " bullet lists and "1. " numbered steps. */
function parseBody(file, body) {
  const blocks = [];
  let list = null;
  const flush = () => {
    if (list) blocks.push(list);
    list = null;
  };
  for (const raw of body.split(/\n\s*\n/)) {
    const lines = raw.split("\n").map((l) => l.trimEnd()).filter((l) => l.trim());
    if (lines.length === 0) continue;
    if (lines[0].startsWith("## ")) {
      flush();
      blocks.push({ type: "h2", text: lines[0].slice(3).trim() });
      if (lines.length > 1) throw new Error(`${file}: put a blank line after "${lines[0]}"`);
      continue;
    }
    if (/^(- |\d+\. )/.test(lines[0])) {
      const type = lines[0].startsWith("- ") ? "ul" : "ol";
      const items = [];
      for (const l of lines) {
        if (/^(- |\d+\. )/.test(l)) items.push(l.replace(/^(- |\d+\. )/, "").trim());
        else if (items.length) items[items.length - 1] += ` ${l.trim()}`;
      }
      flush();
      blocks.push({ type, items });
      continue;
    }
    flush();
    blocks.push({ type: "p", text: lines.map((l) => l.trim()).join(" ") });
  }
  flush();
  return blocks;
}

export function parseGuide(file) {
  const raw = readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(raw);
  if (!match) throw new Error(`${file}: missing front matter`);
  const meta = { summary: [], deadline: [], source: [], related: [] };
  for (const line of match[1].split("\n")) {
    if (!line.trim()) continue;
    const colon = line.indexOf(":");
    if (colon < 0) throw new Error(`${file}: bad front matter line "${line}"`);
    const key = line.slice(0, colon).trim();
    const value = line.slice(colon + 1).trim();
    if (key in meta && Array.isArray(meta[key])) meta[key].push(value);
    else meta[key] = value;
  }
  const slug = path.basename(file, ".md");
  if (meta.slug !== slug) throw new Error(`${file}: slug must be "${slug}"`);
  for (const key of ["title", "description", "category", "reviewed"]) if (!meta[key]) throw new Error(`${file}: missing ${key}`);
  if (!CATEGORIES.has(meta.category)) throw new Error(`${file}: unknown category "${meta.category}"`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(meta.reviewed)) throw new Error(`${file}: reviewed must be YYYY-MM-DD`);
  if (meta.summary.length < 2) throw new Error(`${file}: needs at least 2 summary points`);
  if (meta.source.length === 0) throw new Error(`${file}: needs at least one source`);
  for (const s of meta.source) if (!SOURCE_KEYS.has(s)) throw new Error(`${file}: unknown source "${s}" (add it to src/lib/rules/sources.ts first)`);
  const deadlines = meta.deadline.map((d) => {
    const [label, when, source] = d.split("|").map((p) => p.trim());
    if (!label || !when || !SOURCE_KEYS.has(source)) throw new Error(`${file}: deadline must be "what | when | sourceKey"`);
    return { label, when, source };
  });
  let tool = null;
  if (meta.tool) {
    const [href, label] = meta.tool.split("|").map((p) => p.trim());
    if (!href?.startsWith("/") || !label) throw new Error(`${file}: tool must be "/path | label"`);
    tool = { href, label };
  }
  const blocks = parseBody(file, match[2]);
  if (!blocks.some((b) => b.type === "h2")) throw new Error(`${file}: needs at least one "## " section`);
  return { slug, title: meta.title, description: meta.description, category: meta.category, summary: meta.summary, deadlines, sources: meta.source, related: meta.related.flatMap((r) => r.split(",").map((x) => x.trim()).filter(Boolean)), tool, reviewed: meta.reviewed, blocks };
}

export function loadGuides() {
  const guides = readdirSync(DIR)
    .filter((f) => f.endsWith(".md"))
    .sort()
    .map((f) => parseGuide(path.join(DIR, f)));
  const slugs = new Set(guides.map((g) => g.slug));
  for (const g of guides) {
    for (const r of g.related) if (!slugs.has(r)) throw new Error(`content/guides/${g.slug}.md: related guide "${r}" doesn't exist`);
    const texts = [...g.summary, ...g.blocks.flatMap((b) => (b.type === "p" || b.type === "h2" ? [b.text] : b.items))];
    for (const link of texts.flatMap(inlineLinks)) {
      if (link.startsWith("/guides/") && !slugs.has(link.slice(8))) throw new Error(`content/guides/${g.slug}.md: link to missing guide ${link}`);
      if (!link.startsWith("/") && !link.startsWith("https://")) throw new Error(`content/guides/${g.slug}.md: links must be site paths or https: ${link}`);
    }
  }
  return guides;
}

export function generate() {
  return `// Generated by scripts/build-guides.mjs from content/guides. Do not edit by hand.
import type { Guide } from "./types";

export const GUIDES: Guide[] = ${JSON.stringify(loadGuides(), null, 2)};
`;
}

if (process.argv[1]?.endsWith("build-guides.mjs")) {
  const next = generate();
  if (process.argv.includes("--check")) {
    const current = existsSync(OUT) ? readFileSync(OUT, "utf8") : "";
    if (current !== next) {
      console.error(`${OUT} is out of date. Run: npm run guides`);
      process.exit(1);
    }
    console.log("Guides are up to date.");
  } else {
    writeFileSync(OUT, next);
    console.log(`Wrote ${OUT}`);
  }
}
