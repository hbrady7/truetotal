#!/usr/bin/env node
/**
 * Medically Unlikely Edits: the most units of a code Medicare expects for one
 * patient on one day. Output: public/data/mue/<version>/<table>.json
 *   { "85025": [maxUnits, adjudicationIndicator, rationaleIndex], ... , "_rationales": [...] }
 * Adjudication indicator: 1 = per claim line, 2 = per day (policy, absolute),
 * 3 = per day (clinical; can be overturned on appeal with documentation).
 */
import path from "node:path";
import { assertRange, decode, download, findHeaderRow, freshDir, parseCsv, readSource, sha256, unzip, writeJson, writeManifest } from "./lib.mjs";

const source = readSource("mue");
const outDir = path.join("public", "data", "mue", source.version);
freshDir(outDir);
const files = [];
const rows = {};

for (const [table, url] of Object.entries(source.files)) {
  const bytes = await download(url);
  files.push({ table, url, bytes: bytes.length, sha256: sha256(bytes) });
  const entries = unzip(bytes, (name) => name.toLowerCase().endsWith(".csv"));
  const csvName = Object.keys(entries)[0];
  if (!csvName) throw new Error(`No CSV inside ${url}`);
  const data = parseCsv(decode(entries[csvName]));
  const header = findHeaderRow(data, (r) => r[0]?.includes("hcpcs") && r.some((c) => c.includes("mue value")));
  const rationales = [];
  const rationaleIndex = new Map();
  const out = {};
  for (const row of data.slice(header + 1)) {
    const code = (row[0] ?? "").toUpperCase();
    if (!/^[A-Z0-9]{5}$/.test(code)) continue;
    const value = Number.parseInt(row[1] ?? "", 10);
    const mai = Number.parseInt((row[2] ?? "").trim().charAt(0), 10);
    if (!Number.isInteger(value) || value < 0 || ![1, 2, 3].includes(mai)) continue;
    const rationale = (row[3] ?? "").trim();
    if (!rationaleIndex.has(rationale)) {
      rationaleIndex.set(rationale, rationales.length);
      rationales.push(rationale);
    }
    out[code] = [value, mai, rationaleIndex.get(rationale)];
  }
  const count = Object.keys(out).length;
  assertRange(`MUE ${table} rows`, count, source.expectedRows[table]);
  rows[table] = count;
  writeJson(path.join(outDir, `${table}.json`), { ...out, _rationales: rationales });
  console.log(`MUE ${table}: ${count} codes`);
}

writeManifest("mue", {
  title: source.title,
  publisher: source.publisher,
  page: source.page,
  version: source.version,
  effectiveFrom: source.effectiveFrom,
  retrieved: new Date().toISOString().slice(0, 10),
  rows,
  files,
  path: `/data/mue/${source.version}/`,
  license: source.license,
  notes: source.notes,
});
