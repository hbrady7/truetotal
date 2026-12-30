#!/usr/bin/env node
/**
 * Link check (weekly job): every source and outbound link the site shows or relies on.
 * Broken links (404, 410, other 4xx and 5xx after a retry) are listed for an issue. Sites that
 * block automated checks (401, 403, 429) or can't be reached (timeouts, certificate chains Node
 * can't complete) are listed separately to check by hand.
 * Usage: node --import tsx scripts/jobs/check-links.mjs [report.md]
 * Prints `broken=<count>` and `blocked=<count>` for the workflow.
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const out = process.argv[2];
const USER_AGENT = "Mozilla/5.0 (compatible; TrueTotalLinkCheck/1.0; +https://truetotal.vercel.app/sources)";
const TIMEOUT_MS = 20_000;
const BLOCKED = new Set([401, 403, 429, 999]);

/** url -> where it's used (first few places). */
const links = new Map();
const add = (url, where) => {
  if (!/^https?:\/\//.test(url)) return;
  const clean = url.replace(/[).,;]+$/, "");
  try {
    if (!new URL(clean).hostname.includes(".")) return;
  } catch {
    return; // Placeholders like "https://…" in help text.
  }
  const places = links.get(clean) ?? [];
  if (places.length < 3 && !places.includes(where)) places.push(where);
  links.set(clean, places);
};

function walkFiles(dir, ext) {
  return readdirSync(dir).flatMap((name) => {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) return walkFiles(p, ext);
    return ext.some((e) => p.endsWith(e)) ? [p] : [];
  });
}

// The verified legal sources behind rules, guides and letters.
const { SOURCES } = await import("../../src/lib/rules/sources.ts");
for (const [key, s] of Object.entries(SOURCES)) add(s.url, `sources.ts (${key})`);

// State citations and complaint contacts.
for (const f of readdirSync(path.join("data", "states")).filter((n) => n.endsWith(".json"))) {
  const visit = (node) => {
    if (Array.isArray(node)) node.forEach(visit);
    else if (node && typeof node === "object") {
      for (const [k, v] of Object.entries(node)) {
        if (k === "url" && typeof v === "string") add(v, `data/states/${f}`);
        else visit(v);
      }
    }
  };
  visit(JSON.parse(readFileSync(path.join("data", "states", f), "utf8")));
}

// Dataset pages (the pages people use to check our data, not the large downloads).
for (const f of readdirSync(path.join("data", "sources")).filter((n) => n.endsWith(".json"))) {
  const visit = (node) => {
    if (Array.isArray(node)) node.forEach(visit);
    else if (node && typeof node === "object") {
      for (const [k, v] of Object.entries(node)) {
        if ((k === "page" || k === "metadataUrl") && typeof v === "string") add(v, `data/sources/${f}`);
        else visit(v);
      }
    }
  };
  visit(JSON.parse(readFileSync(path.join("data", "sources", f), "utf8")));
}

// Links written into letters, scripts, guides and page code.
for (const file of [...walkFiles("content", [".md"]), ...walkFiles("app", [".tsx"]), ...walkFiles(path.join("src", "components"), [".tsx"])]) {
  // Allows balanced parentheses, as in eCFR addresses like section-1.501(r)-6.
  for (const m of readFileSync(file, "utf8").matchAll(/https?:\/\/(?:[^\s"'`<>()\]]|\([^\s()]*\))+/g)) {
    if (/localhost|127\.0\.0\.1|example\.(com|org)|\$\{/.test(m[0])) continue;
    add(m[0], file);
  }
}

async function status(url) {
  for (const method of ["HEAD", "GET"]) {
    try {
      const res = await fetch(url, {
        method,
        redirect: "follow",
        headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/pdf,*/*", ...(method === "GET" ? { Range: "bytes=0-1023" } : {}) },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      await res.body?.cancel();
      // Some servers refuse HEAD; try GET before deciding.
      if (method === "HEAD" && (res.status === 405 || res.status === 400 || res.status === 501 || res.status >= 403)) continue;
      return res.status;
    } catch (error) {
      if (method === "GET") return `error: ${error.cause?.code ?? error.name}`;
    }
  }
  return "error";
}

async function check(url) {
  let result = await status(url);
  if (typeof result !== "number" || (result >= 400 && !BLOCKED.has(result))) {
    await new Promise((r) => setTimeout(r, 3000));
    result = await status(url);
  }
  return result;
}

// A few at a time, and one at a time per site, to be polite.
const byHost = new Map();
for (const url of links.keys()) {
  const host = new URL(url).host;
  byHost.set(host, [...(byHost.get(host) ?? []), url]);
}
const results = new Map();
const hosts = [...byHost.keys()];
await Promise.all(
  Array.from({ length: 6 }, async () => {
    for (let host = hosts.shift(); host; host = hosts.shift()) {
      for (const url of byHost.get(host)) {
        results.set(url, await check(url));
        await new Promise((r) => setTimeout(r, 250));
      }
    }
  }),
);

const broken = [...results].filter(([, s]) => typeof s === "number" && s >= 400 && !BLOCKED.has(s));
const blocked = [...results].filter(([, s]) => typeof s !== "number" || BLOCKED.has(s));
const row = ([url, s]) => `- ${url} (${s}) — used in ${links.get(url).join(", ")}`;
const report = [
  `Checked ${results.size} links on ${new Date().toISOString().slice(0, 10)}.`,
  "",
  `**Broken** (${broken.length})`,
  broken.length ? broken.map(row).join("\n") : "- None",
  "",
  `**Blocked our automated check or couldn't be reached, so check by hand** (${blocked.length})`,
  blocked.length ? blocked.map(row).join("\n") : "- None",
  "",
  "To fix a broken link: find the page's new address on the official site, confirm it still says what we cite it for, then update the URL and its checked date. See docs/RUNBOOK.md.",
].join("\n");

if (out) writeFileSync(out, `${report}\n`);
else console.log(report);
console.log(`broken=${broken.length}`);
console.log(`blocked=${blocked.length}`);
