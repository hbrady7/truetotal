#!/usr/bin/env node
/**
 * HCPCS Level II codes (drugs, supplies, ambulance and other non-CPT codes):
 * public descriptions and the dates each code may be used.
 * Output: public/data/hcpcs/<version>/<first letter>.json
 *   { "J1885": [shortDescription, longDescription, addedYYYYMMDD, terminationYYYYMMDD|""], ... }
 * Fixed-width layout: see HCPC<year>_recordlayout.txt in the download.
 */
import path from "node:path";
import { assertRange, decode, download, freshDir, readSource, sha256, unzip, writeJson, writeManifest } from "./lib.mjs";

const source = readSource("hcpcs");

export function parseHcpcs(text) {
  const codes = new Map();
  for (const raw of text.split(/\r?\n/)) {
    if (raw.length < 12) continue;
    const recordType = raw.charAt(10);
    if (recordType !== "3" && recordType !== "4") continue; // procedures only, not modifiers
    const code = raw.slice(0, 5).trim();
    if (!/^[A-Z]\d{4}$/.test(code) || code.startsWith("D")) continue; // dental codes are ADA-copyrighted
    const long = raw.slice(11, 91).trim();
    if (recordType === "3") {
      codes.set(code, {
        short: raw.slice(91, 119).trim(),
        long,
        added: raw.slice(268, 276).trim(),
        terminated: raw.slice(284, 292).trim(),
      });
    } else if (codes.has(code)) {
      const entry = codes.get(code);
      entry.long = `${entry.long} ${long}`.trim();
    }
  }
  return codes;
}

if (process.argv[1]?.endsWith("hcpcs.mjs")) {
  const bytes = await download(source.url);
  const entries = unzip(bytes, (name) => /ANWEB\.txt$/i.test(name));
  const name = Object.keys(entries)[0];
  if (!name) throw new Error("HCPCS text file not found in the zip");
  const codes = parseHcpcs(decode(entries[name]));
  assertRange("HCPCS codes", codes.size, source.expectedRows.codes);
  const outDir = path.join("public", "data", "hcpcs", source.version);
  freshDir(outDir);
  const shards = new Map();
  for (const [code, e] of codes) {
    const letter = code.charAt(0);
    if (!shards.has(letter)) shards.set(letter, {});
    shards.get(letter)[code] = [e.short, e.long, e.added, /^\d{8}$/.test(e.terminated) ? e.terminated : ""];
  }
  for (const [letter, content] of shards) writeJson(path.join(outDir, `${letter}.json`), content);
  console.log(`HCPCS: ${codes.size} codes in ${shards.size} files`);
  writeManifest("hcpcs", {
    title: source.title,
    publisher: source.publisher,
    page: source.page,
    version: source.version,
    effectiveFrom: source.effectiveFrom,
    retrieved: new Date().toISOString().slice(0, 10),
    rows: { codes: codes.size },
    files: [{ url: source.url, bytes: bytes.length, sha256: sha256(bytes) }],
    path: `/data/hcpcs/${source.version}/`,
    license: source.license,
    notes: source.notes,
  });
}
