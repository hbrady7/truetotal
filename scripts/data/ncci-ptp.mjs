#!/usr/bin/env node
/**
 * NCCI procedure-to-procedure edits: pairs of codes Medicare says shouldn't be
 * billed together for the same patient on the same day.
 *
 * Output: public/data/ncci/<version>/<table>/<PFX>.json, one file per first
 * three characters of the column-1 code:
 *   { "r": [rationale texts], "e": { "<col1>": "<record>,<record>,..." } }
 * A record is: column-2 code (5) + modifier indicator (0 = never allowed,
 * 1 = allowed with an NCCI-associated modifier), then optionally
 * "@YYYYMMDD" (effective date, only if after the cutoff), "~YYYYMMDD"
 * (deletion date) and "#n" (rationale index, when not 0).
 */
import path from "node:path";
import { assertRange, decode, download, freshDir, readSource, sha256, unzip, writeJson, writeManifest } from "./lib.mjs";

const source = readSource("ncci-ptp");

/** Parses one PTP text file and adds its edits to `edits` (Map<col1, string[]>). */
export function addEdits(text, edits, rationales, cutoff) {
  let kept = 0;
  for (const line of text.split(/\r?\n/)) {
    const p = line.split("\t");
    const c1 = (p[0] ?? "").trim();
    const c2 = (p[1] ?? "").trim();
    if (!/^[0-9A-Z]{5}$/.test(c1) || !/^[0-9A-Z]{5}$/.test(c2)) continue;
    const eff = (p[3] ?? "").trim();
    const del = (p[4] ?? "").trim();
    const mod = (p[5] ?? "").trim();
    if (mod !== "0" && mod !== "1") continue;
    if (del && del !== "*" && del < cutoff) continue;
    const why = (p[6] ?? "").trim();
    if (!rationales.has(why)) rationales.set(why, rationales.size);
    let record = c2 + mod;
    if (/^\d{8}$/.test(eff) && eff > cutoff) record += `@${eff}`;
    if (/^\d{8}$/.test(del)) record += `~${del}`;
    const r = rationales.get(why);
    if (r) record += `#${r}`;
    const list = edits.get(c1);
    if (list) list.push(record);
    else edits.set(c1, [record]);
    kept += 1;
  }
  return kept;
}

if (process.argv[1]?.endsWith("ncci-ptp.mjs")) {
  const baseDir = path.join("public", "data", "ncci", source.version);
  freshDir(baseDir);
  const files = [];
  const rows = {};
  const shardCounts = {};
  for (const [table, urls] of Object.entries(source.files)) {
    const edits = new Map();
    const rationales = new Map();
    let kept = 0;
    for (const url of urls) {
      const bytes = await download(url);
      files.push({ table, url, bytes: bytes.length, sha256: sha256(bytes) });
      const entries = unzip(bytes, (name) => name.toLowerCase().endsWith(".txt"));
      for (const content of Object.values(entries)) kept += addEdits(decode(content), edits, rationales, source.cutoff);
      console.log(`${table}: ${url.split("/").pop()} -> ${kept} edits so far`);
    }
    assertRange(`NCCI ${table} edits`, kept, source.expectedRows[table]);
    rows[table] = kept;
    const shards = new Map();
    for (const [c1, list] of edits) {
      const prefix = c1.slice(0, 3);
      if (!shards.has(prefix)) shards.set(prefix, {});
      shards.get(prefix)[c1] = list.sort().join(",");
    }
    const rationaleList = [...rationales.entries()].sort((a, b) => a[1] - b[1]).map(([text]) => text);
    for (const [prefix, entries] of shards) writeJson(path.join(baseDir, table, `${prefix}.json`), { r: rationaleList, e: entries });
    shardCounts[table] = shards.size;
    console.log(`${table}: ${kept} edits in ${shards.size} shards`);
  }
  writeManifest("ncci-ptp", {
    title: source.title,
    publisher: source.publisher,
    page: source.page,
    version: source.version,
    release: source.release,
    effectiveFrom: source.effectiveFrom,
    retrieved: new Date().toISOString().slice(0, 10),
    rows,
    shards: shardCounts,
    files,
    path: `/data/ncci/${source.version}/`,
    license: source.license,
    notes: source.notes,
  });
}
