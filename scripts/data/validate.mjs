#!/usr/bin/env node
/**
 * Checks the published data before it ships (Part G, gate 7): every dataset in
 * the manifest has a source record, a source page, a retrieval date, row counts
 * in the expected range, and files that exist and parse.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { stateSourceHash } from "./states.mjs";

const problems = [];
const manifestFile = path.join("public", "data", "manifest.json");
if (!existsSync(manifestFile)) {
  console.log("No data published yet (public/data/manifest.json is missing).");
  process.exit(0);
}
const manifest = JSON.parse(readFileSync(manifestFile, "utf8"));

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

let fileCount = 0;
for (const [dataset, entry] of Object.entries(manifest.datasets ?? {})) {
  const sourceFile = path.join("data", "sources", `${dataset}.json`);
  if (!existsSync(sourceFile)) problems.push(`${dataset}: no source record at ${sourceFile}`);
  const source = existsSync(sourceFile) ? JSON.parse(readFileSync(sourceFile, "utf8")) : {};
  for (const field of ["title", "publisher", "page", "version", "retrieved", "path", "license"]) {
    if (!entry[field]) problems.push(`${dataset}: manifest is missing "${field}"`);
  }
  if (entry.page && !/^https:\/\/([a-z0-9-]+\.)*(cms\.gov|hhs\.gov|data\.cms\.gov|irs\.gov|consumerfinance\.gov|medicaid\.gov|ecfr\.gov|federalregister\.gov|usa\.gov)\//.test(entry.page)) {
    problems.push(`${dataset}: source page is not an official government site: ${entry.page}`);
  }
  // The published state files must be exactly the researched ones in data/states.
  if (dataset === "states" && entry.sourceHash !== stateSourceHash()) {
    problems.push("states: data/states changed since it was published; run node scripts/data/states.mjs");
  }
  for (const [table, count] of Object.entries(entry.rows ?? {})) {
    const range = source.expectedRows?.[table];
    if (range && !(count >= range[0] && count <= range[1])) problems.push(`${dataset}/${table}: ${count} rows, expected ${range[0]}-${range[1]}`);
  }
  const dir = path.join("public", entry.path ?? "");
  if (!existsSync(dir)) {
    problems.push(`${dataset}: output folder ${dir} is missing`);
    continue;
  }
  for (const file of walk(dir)) {
    fileCount += 1;
    if (!file.endsWith(".json")) continue;
    try {
      JSON.parse(readFileSync(file, "utf8"));
    } catch {
      problems.push(`${file}: not valid JSON`);
    }
  }
}

// Vercel deploys slow down with very many files; keep well under ~5,000.
if (fileCount > 4500) problems.push(`public/data has ${fileCount} files; keep it under 4,500`);

if (problems.length) {
  console.error("Data validation failed:\n" + problems.map((p) => `  - ${p}`).join("\n"));
  process.exit(1);
}
console.log(`Data validation passed: ${Object.keys(manifest.datasets ?? {}).length} datasets, ${fileCount} files.`);
