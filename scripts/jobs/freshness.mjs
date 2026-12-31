#!/usr/bin/env node
/**
 * Content freshness (monthly job): lists guides and state pages not reviewed in 6 months,
 * and legal sources not checked in 12 months. Writes a Markdown report to the path given
 * (or stdout) and prints `stale=<count>` for the workflow.
 * Usage: node --import tsx scripts/jobs/freshness.mjs [report.md] [--today=YYYY-MM-DD]
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const out = args.find((a) => !a.startsWith("--"));
const today = args.find((a) => a.startsWith("--today="))?.slice(8) ?? new Date().toISOString().slice(0, 10);

/** The date `months` months before `iso`, as YYYY-MM-DD. */
export function monthsBefore(iso, months) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - months);
  return d.toISOString().slice(0, 10);
}

const guideCutoff = monthsBefore(today, 6);
const sourceCutoff = monthsBefore(today, 12);

const guides = readdirSync(path.join("content", "guides"))
  .filter((f) => f.endsWith(".md"))
  .map((f) => {
    const text = readFileSync(path.join("content", "guides", f), "utf8");
    return { name: `content/guides/${f}`, date: /^reviewed:\s*(\S+)/m.exec(text)?.[1] ?? "never" };
  });

const states = readdirSync(path.join("data", "states"))
  .filter((f) => f.endsWith(".json"))
  .map((f) => {
    const data = JSON.parse(readFileSync(path.join("data", "states", f), "utf8"));
    return { name: `data/states/${f} (${data.name})`, date: data.lastVerified ?? "never" };
  });

// Legal sources are checked when a rule or guide is written; recheck each at least once a year.
const { SOURCES } = await import("../../src/lib/rules/sources.ts");
const sources = Object.values(SOURCES).map((s) => ({ name: s.title, date: s.checked }));

const staleGuides = guides.filter((g) => g.date === "never" || g.date < guideCutoff);
const staleStates = states.filter((s) => s.date === "never" || s.date < guideCutoff);
const staleSources = sources.filter((s) => s.date < sourceCutoff);
const stale = staleGuides.length + staleStates.length + staleSources.length;

const list = (rows) => rows.map((r) => `- ${r.name}: last ${r.date === "never" ? "never reviewed" : `reviewed ${r.date}`}`).join("\n");
const report = [
  `Content freshness check on ${today}.`,
  "",
  `**Guides not reviewed since ${guideCutoff}** (${staleGuides.length} of ${guides.length})`,
  staleGuides.length ? list(staleGuides) : "- None",
  "",
  `**State pages not verified since ${guideCutoff}** (${staleStates.length} of ${states.length})`,
  staleStates.length ? list(staleStates) : "- None",
  "",
  `**Legal sources not checked since ${sourceCutoff}** (${staleSources.length} of ${sources.length})`,
  staleSources.length ? list(staleSources) : "- None",
  "",
  "To fix: reread each one against its official sources, update anything that changed, and set its review date (`reviewed:` in the guide, `lastVerified` and each citation's `checked` in the state file, `checked` in src/lib/rules/sources.ts). See docs/RUNBOOK.md.",
].join("\n");

if (out) writeFileSync(out, `${report}\n`);
else console.log(report);
console.log(`stale=${stale}`);
