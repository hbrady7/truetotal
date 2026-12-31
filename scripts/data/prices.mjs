#!/usr/bin/env node
/**
 * Medicare payment rates used for price context ("Fair price check"):
 * hospital outpatient (OPPS Addendum B), clinical lab (CLFS) and Part B drugs (ASP).
 * Output: public/data/prices/<version>/<first two characters>.json
 *   { "<code>": { "o": [statusIndicator, nationalRateCents], "l": labRateCents, "d": [dosage, limitCentsPerUnit] } }
 * Descriptions are dropped.
 */
import path from "node:path";
import { assertRange, decode, download, findHeaderRow, freshDir, parseCsv, readSource, sha256, unzip, writeJson, writeManifest } from "./lib.mjs";

const source = readSource("prices");
const cents = (s) => {
  const n = Number.parseFloat(String(s ?? "").replace(/[$,\s]/g, ""));
  return Number.isFinite(n) ? Math.round(n * 100) : null;
};
const codeOk = (c) => /^[0-9A-Z]{5}$/.test(c) && !c.startsWith("D");

async function fetchEntries(info, test) {
  const bytes = await download(info.url);
  const entries = unzip(bytes, (name) => test(path.basename(name)));
  const name = Object.keys(entries)[0];
  if (!name) throw new Error(`Expected file not found in ${info.url}`);
  return { text: decode(entries[name]), file: { url: info.url, bytes: bytes.length, sha256: sha256(bytes) } };
}

export function parseOpps(text) {
  const rows = text.split(/\r?\n/).map((line) => line.split("\t").map((c) => c.replace(/^"|"$/g, "").trim()));
  const header = findHeaderRow(rows, (r) => r[0] === "hcpcs code" && r.includes("si"));
  const cols = rows[header].map((c) => c.toLowerCase().trim());
  const iSi = cols.indexOf("si");
  const iRate = cols.indexOf("payment rate");
  const out = {};
  for (const r of rows.slice(header + 1)) {
    const code = (r[0] ?? "").toUpperCase();
    if (!codeOk(code)) continue;
    const rate = cents(r[iRate]);
    out[code] = [r[iSi] ?? "", rate ?? 0];
  }
  return out;
}

export function parseClfs(text) {
  const rows = parseCsv(text);
  const header = findHeaderRow(rows, (r) => r.includes("hcpcs") && r.includes("rate"));
  const cols = rows[header].map((c) => c.toLowerCase());
  const iCode = cols.indexOf("hcpcs");
  const iMod = cols.indexOf("mod");
  const iRate = cols.indexOf("rate");
  const out = {};
  for (const r of rows.slice(header + 1)) {
    const code = (r[iCode] ?? "").toUpperCase();
    if (!codeOk(code) || (r[iMod] ?? "").trim()) continue;
    const rate = cents(r[iRate]);
    if (rate !== null && rate > 0) out[code] = rate;
  }
  return out;
}

export function parseAsp(text) {
  const rows = parseCsv(text);
  const header = findHeaderRow(rows, (r) => r[0] === "hcpcs code" && r.some((c) => c.includes("payment limit")));
  const cols = rows[header].map((c) => c.toLowerCase());
  const iDose = cols.findIndex((c) => c.includes("dosage"));
  const iLimit = cols.findIndex((c) => c.includes("payment limit"));
  const out = {};
  for (const r of rows.slice(header + 1)) {
    const code = (r[0] ?? "").toUpperCase();
    if (!codeOk(code)) continue;
    const limit = Number.parseFloat(String(r[iLimit] ?? "").replace(/[$,]/g, ""));
    if (Number.isFinite(limit) && limit > 0) out[code] = [(r[iDose] ?? "").trim(), Math.round(limit * 1000) / 10];
  }
  return out;
}

if (process.argv[1]?.endsWith("prices.mjs")) {
  const opps = await fetchEntries(source.opps, (n) => /addendum_b.*\.txt$/i.test(n));
  const clfs = await fetchEntries(source.clfs, (n) => /^PUF_CLFS.*\.csv$/i.test(n));
  const asp = await fetchEntries(source.asp, (n) => /payment limit file.*\.csv$/i.test(n));
  const o = parseOpps(opps.text);
  const l = parseClfs(clfs.text);
  const d = parseAsp(asp.text);
  assertRange("OPPS codes", Object.keys(o).length, source.expectedRows.opps);
  assertRange("CLFS codes", Object.keys(l).length, source.expectedRows.clfs);
  assertRange("ASP codes", Object.keys(d).length, source.expectedRows.asp);
  const all = new Set([...Object.keys(o), ...Object.keys(l), ...Object.keys(d)]);
  const shards = new Map();
  for (const code of all) {
    const entry = {};
    if (o[code]) entry.o = o[code];
    if (l[code] !== undefined) entry.l = l[code];
    if (d[code]) entry.d = d[code];
    const prefix = code.slice(0, 2);
    if (!shards.has(prefix)) shards.set(prefix, {});
    shards.get(prefix)[code] = entry;
  }
  const outDir = path.join("public", "data", "prices", source.version);
  freshDir(outDir);
  for (const [prefix, content] of shards) writeJson(path.join(outDir, `${prefix}.json`), content);
  console.log(`Prices: OPPS ${Object.keys(o).length}, CLFS ${Object.keys(l).length}, ASP ${Object.keys(d).length}, ${shards.size} shards`);
  writeManifest("prices", {
    title: source.title,
    publisher: source.publisher,
    page: source.page,
    version: source.version,
    retrieved: new Date().toISOString().slice(0, 10),
    releases: { opps: source.opps.release, clfs: source.clfs.release, asp: source.asp.release },
    rows: { opps: Object.keys(o).length, clfs: Object.keys(l).length, asp: Object.keys(d).length },
    files: [opps.file, clfs.file, asp.file],
    path: `/data/prices/${source.version}/`,
    license: source.license,
    notes: source.notes,
  });
}
