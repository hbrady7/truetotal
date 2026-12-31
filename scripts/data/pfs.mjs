#!/usr/bin/env node
/**
 * Medicare Physician Fee Schedule: relative value units per code, geographic
 * adjustments per locality, and the ZIP code to locality map.
 * Output under public/data/pfs/<version>/:
 *   <year>/rvu-<first two characters>.json  { "71046": [status, work, peNonFacility, peFacility, mp, pctc, global], "71046-26": [...] }
 *   <year>/meta.json                       { conversionFactor, localities: { "0111205": [pwGpci, peGpci, mpGpci, state, name] } }
 *   zip-locality.json                      { zip3: { "941": "0111205" }, zip5: { "94105": "0111206" } }
 *   zip-state.json                         { zip3: { "941": "CA" }, zip5: { "<exceptions>": "NV" } } (state of each ZIP, from the same CMS file)
 * The CMS file's CPT descriptions are dropped (AMA copyright).
 */
import path from "node:path";
import { assertRange, decode, download, findHeaderRow, freshDir, parseCsv, readSource, sha256, unzip, writeJson, writeManifest } from "./lib.mjs";

const source = readSource("pfs");
const num = (s) => {
  const n = Number.parseFloat(String(s ?? "").replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
};

function parseRvu(rows) {
  const header = findHeaderRow(rows, (r) => r[0] === "hcpcs" && r[1] === "mod" && r.includes("description"));
  const cols = rows[header].map((c) => c.toUpperCase());
  const at = (name, from = 0) => {
    const i = cols.indexOf(name, from);
    if (i < 0) throw new Error(`RVU column ${name} not found`);
    return i;
  };
  const iStatus = at("CODE");
  const iWork = at("RVU");
  const iPeNf = at("PE RVU");
  const iPeF = at("PE RVU", iPeNf + 1);
  const iMp = at("RVU", iPeF + 1);
  const iPctc = at("IND");
  const iGlob = at("DAYS");
  const iCf = at("FACTOR");
  const out = {};
  let cf = 0;
  for (const r of rows.slice(header + 1)) {
    const code = (r[0] ?? "").toUpperCase();
    if (!/^[0-9A-Z]{5}$/.test(code) || code.startsWith("D")) continue;
    const mod = (r[1] ?? "").toUpperCase();
    const key = mod ? `${code}-${mod}` : code;
    out[key] = [r[iStatus] ?? "", num(r[iWork]), num(r[iPeNf]), num(r[iPeF]), num(r[iMp]), r[iPctc] ?? "", r[iGlob] ?? ""];
    if (!cf) cf = num(r[iCf]);
  }
  return { rvus: out, conversionFactor: cf };
}

function parseGpci(rows) {
  const header = findHeaderRow(rows, (r) => r.some((c) => c.includes("locality number")) && r.some((c) => c.includes("pe gpci")));
  const cols = rows[header].map((c) => c.toLowerCase());
  const iMac = cols.findIndex((c) => c.includes("contractor") || c.includes("mac"));
  const iState = cols.findIndex((c) => c === "state");
  const iLoc = cols.findIndex((c) => c.includes("locality number"));
  const iName = cols.findIndex((c) => c.includes("locality name"));
  const iPwFloor = cols.findIndex((c) => c.includes("pw gpci") && c.includes("with 1.0"));
  const iPw = iPwFloor >= 0 ? iPwFloor : cols.findIndex((c) => c.includes("pw gpci"));
  const iPe = cols.findIndex((c) => c.includes("pe gpci"));
  const iMp = cols.findIndex((c) => c.includes("mp gpci"));
  const localities = {};
  for (const r of rows.slice(header + 1)) {
    const mac = (r[iMac] ?? "").replace(/\D/g, "").padStart(5, "0");
    const loc = (r[iLoc] ?? "").replace(/\D/g, "").padStart(2, "0");
    if (mac.length !== 5 || !/^\d{2}$/.test(loc) || !r[iPe]) continue;
    localities[`${mac}${loc}`] = [num(r[iPw]), num(r[iPe]), num(r[iMp]), (r[iState] ?? "").trim(), (r[iName] ?? "").replace(/\*+$/, "").trim()];
  }
  return localities;
}

/** One value per 3-digit prefix (the most common), plus the ZIP codes that differ from it. */
function compressByPrefix(byZip) {
  const groups = new Map();
  for (const [zip, key] of byZip) {
    const p = zip.slice(0, 3);
    if (!groups.has(p)) groups.set(p, new Map());
    const g = groups.get(p);
    g.set(key, (g.get(key) ?? 0) + 1);
  }
  const zip3 = {};
  const zip5 = {};
  for (const [p, counts] of groups) {
    const majority = [...counts.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0][0];
    zip3[p] = majority;
  }
  for (const [zip, key] of byZip) if (zip3[zip.slice(0, 3)] !== key) zip5[zip] = key;
  return { zip3, zip5 };
}

// The CMS file splits Kansas and Missouri by Medicare contractor area (eastern and western).
const STATE_ALIASES = { EK: "KS", WK: "KS", EM: "MO", WM: "MO" };

export function parseZip5(text) {
  const byZip = new Map();
  const stateByZip = new Map();
  for (const line of text.split(/\r?\n/)) {
    if (line.length < 14) continue;
    const zip = line.slice(2, 7);
    if (!/^\d{5}$/.test(zip)) continue;
    byZip.set(zip, `${line.slice(7, 12)}${line.slice(12, 14)}`);
    const raw = line.slice(0, 2);
    const state = STATE_ALIASES[raw] ?? raw;
    if (/^[A-Z]{2}$/.test(state)) stateByZip.set(zip, state);
  }
  return { ...compressByPrefix(byZip), states: compressByPrefix(stateByZip), count: byZip.size };
}

if (process.argv[1]?.endsWith("pfs.mjs")) {
  const outDir = path.join("public", "data", "pfs", source.version);
  freshDir(outDir);
  const files = [];
  const rows = {};
  let localityCount = 0;
  for (const [year, info] of Object.entries(source.years)) {
    const bytes = await download(info.url);
    files.push({ year, url: info.url, bytes: bytes.length, sha256: sha256(bytes) });
    const entries = unzip(bytes, (name) => /^PPRRVU.*\.csv$/i.test(path.basename(name)) || /^GPCI.*\.csv$/i.test(path.basename(name)));
    const rvuName = Object.keys(entries).find((n) => /PPRRVU/i.test(n));
    const gpciName = Object.keys(entries).find((n) => /GPCI/i.test(n));
    if (!rvuName || !gpciName) throw new Error(`RVU or GPCI CSV missing in ${info.url}`);
    const { rvus, conversionFactor } = parseRvu(parseCsv(decode(entries[rvuName])));
    const localities = parseGpci(parseCsv(decode(entries[gpciName])));
    const codeCount = new Set(Object.keys(rvus).map((k) => k.slice(0, 5))).size;
    assertRange(`PFS ${year} codes`, codeCount, source.expectedRows[year]);
    assertRange(`PFS ${year} localities`, Object.keys(localities).length, source.expectedRows.localities);
    if (!(conversionFactor > 20 && conversionFactor < 60)) throw new Error(`Unexpected conversion factor ${conversionFactor}`);
    rows[year] = codeCount;
    localityCount = Object.keys(localities).length;
    const shards = new Map();
    for (const [key, value] of Object.entries(rvus)) {
      const prefix = key.slice(0, 2);
      if (!shards.has(prefix)) shards.set(prefix, {});
      shards.get(prefix)[key] = value;
    }
    for (const [prefix, content] of shards) writeJson(path.join(outDir, year, `rvu-${prefix}.json`), content);
    writeJson(path.join(outDir, year, "meta.json"), { year: Number(year), release: info.release, conversionFactor, localities });
    console.log(`PFS ${year}: ${codeCount} codes, CF ${conversionFactor}, ${localityCount} localities, ${shards.size} shards`);
  }
  const zipBytes = await download(source.zipLocality.url);
  files.push({ url: source.zipLocality.url, bytes: zipBytes.length, sha256: sha256(zipBytes) });
  const zipEntries = unzip(zipBytes, (name) => /ZIP5_.*\.txt$/i.test(path.basename(name)));
  const zipName = Object.keys(zipEntries)[0];
  if (!zipName) throw new Error("ZIP5 file missing");
  const zips = parseZip5(decode(zipEntries[zipName]));
  assertRange("ZIP codes", zips.count, source.expectedRows.zips);
  rows.zips = zips.count;
  rows.localities = localityCount;
  writeJson(path.join(outDir, "zip-locality.json"), { release: source.zipLocality.release, zip3: zips.zip3, zip5: zips.zip5 });
  writeJson(path.join(outDir, "zip-state.json"), { release: source.zipLocality.release, zip3: zips.states.zip3, zip5: zips.states.zip5 });
  console.log(`ZIP codes: ${zips.count} (${Object.keys(zips.zip3).length} prefixes, ${Object.keys(zips.zip5).length} exceptions)`);
  writeManifest("pfs", {
    title: source.title,
    publisher: source.publisher,
    page: source.page,
    version: source.version,
    retrieved: new Date().toISOString().slice(0, 10),
    rows,
    files,
    path: `/data/pfs/${source.version}/`,
    license: source.license,
    notes: source.notes,
  });
}
