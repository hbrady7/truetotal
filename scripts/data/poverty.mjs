#!/usr/bin/env node
/**
 * HHS poverty guidelines for the 48 contiguous states and DC, Alaska and Hawaii.
 * Output: public/data/poverty/<year>.json
 *   { year, regions: { contiguous: { base: [1..8 persons], perAdditional }, alaska: {...}, hawaii: {...} } }
 */
import path from "node:path";
import { assertRange, freshDir, readSource, sha256, writeJson, writeManifest, USER_AGENT } from "./lib.mjs";

const source = readSource("poverty");

export function parseGuidelines(html, year) {
  const text = html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");
  const region = (marker) => {
    const start = text.indexOf(`${year} POVERTY GUIDELINES FOR ${marker}`);
    if (start < 0) throw new Error(`Table not found: ${marker}`);
    const segment = text.slice(start, start + 1500);
    const amounts = [...segment.matchAll(/\$([\d,]+)/g)].map((m) => Number(m[1].replace(/,/g, "")));
    const extra = /add \$([\d,]+) for each additional person/i.exec(segment);
    if (amounts.length < 8 || !extra) throw new Error(`Couldn't read the ${marker} table`);
    const base = amounts.slice(0, 8);
    for (let i = 1; i < base.length; i += 1) if (!(base[i] > base[i - 1])) throw new Error(`${marker} amounts are not increasing`);
    return { base, perAdditional: Number(extra[1].replace(/,/g, "")) };
  };
  return {
    contiguous: region("THE 48 CONTIGUOUS STATES AND THE DISTRICT OF COLUMBIA"),
    alaska: region("ALASKA"),
    hawaii: region("HAWAII"),
  };
}

if (process.argv[1]?.endsWith("poverty.mjs")) {
  const response = await fetch(source.page, { headers: { "User-Agent": USER_AGENT } });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const html = await response.text();
  const regions = parseGuidelines(html, source.year);
  assertRange("Poverty guideline for 4 people", regions.contiguous.base[3], source.expectedRows.householdOf4);
  const outDir = path.join("public", "data", "poverty");
  freshDir(outDir);
  writeJson(path.join(outDir, `${source.year}.json`), { year: source.year, regions });
  console.log(`Poverty guidelines ${source.year}: household of 4 = $${regions.contiguous.base[3]}`);
  writeManifest("poverty", {
    title: source.title,
    publisher: source.publisher,
    page: source.page,
    version: source.version,
    retrieved: new Date().toISOString().slice(0, 10),
    rows: { householdOf4: regions.contiguous.base[3] },
    files: [{ url: source.page, bytes: html.length, sha256: sha256(new TextEncoder().encode(html)) }],
    path: "/data/poverty/",
    license: source.license,
    notes: source.notes,
  });
}
