#!/usr/bin/env node
// Builds the code lookup's word-search index from the published HCPCS data:
// active HCPCS Level II codes with CMS's short descriptions (public). CPT codes
// are searched in the browser against our own descriptions, never AMA text.
// Runs before `next dev` and `next build`. The output is not committed.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const manifest = JSON.parse(readFileSync(path.join("public", "data", "manifest.json"), "utf8"));
const version = manifest.datasets?.hcpcs?.version;
if (!version) {
  console.log("No HCPCS data: skipping the code search index.");
  process.exit(0);
}
const out = path.join("public", "search", `hcpcs-${version}.json`);
if (!existsSync(out)) {
  rmSync(path.join("public", "search"), { recursive: true, force: true });
  mkdirSync(path.dirname(out), { recursive: true });
  const dir = path.join("public", "data", "hcpcs", version);
  const rows = [];
  for (const file of readdirSync(dir).filter((f) => /^[A-Z]\.json$/.test(f))) {
    const shard = JSON.parse(readFileSync(path.join(dir, file), "utf8"));
    for (const [code, [short, , , terminated]] of Object.entries(shard)) {
      if (!terminated) rows.push([code, short]);
    }
  }
  rows.sort((a, b) => a[0].localeCompare(b[0]));
  writeFileSync(out, JSON.stringify(rows));
  console.log(`Wrote ${rows.length} HCPCS codes to ${out}`);
}
