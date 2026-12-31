#!/usr/bin/env node
/**
 * Hospitals from CMS's Hospital General Information file, for picking the
 * hospital that sent a bill and knowing whether it's nonprofit.
 * Output: public/data/hospitals/<version>/<STATE>.json
 *   [[ccn, name, city, zip, ownership, type, emergency], ...]
 * ownership: np (voluntary non-profit), gov (state/local/district), fed (federal, VA, DoD),
 *            prop (for-profit), phys (physician-owned), tribal.
 */
import path from "node:path";
import { assertRange, download, freshDir, parseCsv, readSource, sha256, USER_AGENT, writeJson, writeManifest } from "./lib.mjs";

const source = readSource("hospitals");

export function ownershipCode(text) {
  const t = text.toLowerCase();
  if (t.startsWith("voluntary non-profit")) return "np";
  if (t.includes("veterans") || t.includes("defense") || t.includes("federal")) return "fed";
  if (t.startsWith("government")) return "gov";
  if (t.startsWith("proprietary")) return "prop";
  if (t.startsWith("physician")) return "phys";
  if (t.startsWith("tribal")) return "tribal";
  return "other";
}

if (process.argv[1]?.endsWith("hospitals.mjs")) {
  const metaResponse = await fetch(source.metadataUrl, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" } });
  if (!metaResponse.ok) throw new Error(`CMS metadata request failed (${metaResponse.status})`);
  const meta = await metaResponse.json();
  const url = meta.distribution?.find((d) => /csv/i.test(d.mediaType ?? d.downloadURL))?.downloadURL;
  if (!url) throw new Error("No CSV download in the CMS metadata");
  const bytes = await download(url);
  const rows = parseCsv(new TextDecoder("utf-8").decode(bytes));
  const header = rows[0].map((c) => c.toLowerCase());
  const col = (name) => {
    const i = header.indexOf(name);
    if (i < 0) throw new Error(`Column ${name} missing`);
    return i;
  };
  const [iId, iName, iCity, iState, iZip, iType, iOwn, iEr] = ["facility id", "facility name", "city/town", "state", "zip code", "hospital type", "hospital ownership", "emergency services"].map(col);
  const byState = new Map();
  for (const r of rows.slice(1)) {
    const state = (r[iState] ?? "").toUpperCase();
    if (!/^[A-Z]{2}$/.test(state)) continue;
    const entry = [r[iId], r[iName], r[iCity], (r[iZip] ?? "").slice(0, 5), ownershipCode(r[iOwn] ?? ""), r[iType] ?? "", (r[iEr] ?? "").toLowerCase() === "yes" ? 1 : 0];
    byState.set(state, [...(byState.get(state) ?? []), entry]);
  }
  const total = [...byState.values()].reduce((s, list) => s + list.length, 0);
  assertRange("Hospitals", total, source.expectedRows.hospitals);
  const outDir = path.join("public", "data", "hospitals", source.version);
  freshDir(outDir);
  for (const [state, list] of byState) writeJson(path.join(outDir, `${state}.json`), list.sort((a, b) => a[1].localeCompare(b[1])));
  console.log(`Hospitals: ${total} in ${byState.size} states and territories`);
  writeManifest("hospitals", {
    title: source.title,
    publisher: source.publisher,
    page: source.page,
    version: source.version,
    retrieved: new Date().toISOString().slice(0, 10),
    modified: meta.modified,
    rows: { hospitals: total },
    files: [{ url, bytes: bytes.length, sha256: sha256(bytes) }],
    path: `/data/hospitals/${source.version}/`,
    license: source.license,
    notes: source.notes,
  });
}
