#!/usr/bin/env node
/**
 * HHS poverty guidelines for the 48 contiguous states and DC, Alaska and Hawaii.
 * Output: public/data/poverty/<year>.json
 *   { year, regions: { contiguous: { base: [1..8 persons], perAdditional }, alaska: {...}, hawaii: {...} } }
 */
import path from "node:path";
import { assertRange, freshDir, readSource, sha256, writeJson, writeManifest, USER_AGENT } from "./lib.mjs";

const source = readSource("poverty");

/** Reads the three tables from ASPE's page or the Federal Register notice (both print them the same way). */
export function parseGuidelines(html, year) {
  const text = html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");
  const region = (marker) => {
    const heading = new RegExp(`${year} POVERTY GUIDELINES FOR ${marker}`, "i").exec(text);
    if (!heading) throw new Error(`Table not found: ${marker}`);
    // Each table ends with its "add $X for each additional person" sentence; never read into the next one.
    const rest = text.slice(heading.index, heading.index + 1500);
    const extra = /add \$([\d,]+) for each additional person/i.exec(rest);
    const segment = extra ? rest.slice(0, extra.index) : rest;
    const rows = [...segment.matchAll(/\b([1-8])\s+\$?(\d{1,3}(?:,\d{3})+)\b/g)];
    const base = [];
    for (const [, persons, amount] of rows) if (Number(persons) === base.length + 1) base.push(Number(amount.replace(/,/g, "")));
    if (base.length !== 8 || !extra) throw new Error(`Couldn't read the ${marker} table`);
    for (let i = 1; i < base.length; i += 1) if (!(base[i] > base[i - 1])) throw new Error(`${marker} amounts are not increasing`);
    return { base, perAdditional: Number(extra[1].replace(/,/g, "")) };
  };
  return {
    contiguous: region("THE 48 CONTIGUOUS STATES AND THE DISTRICT OF COLUMBIA"),
    alaska: region("ALASKA"),
    hawaii: region("HAWAII"),
  };
}

async function fetchText(url) {
  const response = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
  if (!response.ok) throw new Error(`HTTP ${response.status} from ${url}`);
  return response.text();
}

/** The year's "Annual Update of the HHS Poverty Guidelines" notice, from the Federal Register API. */
export async function federalRegisterNotice(year) {
  const query = new URLSearchParams({
    "conditions[term]": '"Annual Update of the HHS Poverty Guidelines"',
    "conditions[agencies][]": "health-and-human-services-department",
    "conditions[publication_date][gte]": `${year}-01-01`,
    "conditions[publication_date][lte]": `${year}-12-31`,
    order: "oldest",
    per_page: "5",
  });
  for (const field of ["title", "publication_date", "body_html_url", "html_url"]) query.append("fields[]", field);
  const list = JSON.parse(await fetchText(`https://www.federalregister.gov/api/v1/documents.json?${query}`));
  const notice = (list.results ?? []).find((r) => r.title === "Annual Update of the HHS Poverty Guidelines");
  if (!notice) throw new Error(`No ${year} poverty guidelines notice in the Federal Register yet`);
  return { url: notice.body_html_url, page: notice.html_url };
}

if (process.argv[1]?.endsWith("poverty.mjs")) {
  // ASPE's page first; its server turns away some cloud computers, so the Federal Register notice is the backup.
  let html;
  let usedUrl = source.page;
  try {
    html = await fetchText(source.page);
    parseGuidelines(html, source.year);
  } catch (error) {
    console.warn(`ASPE page unavailable (${error.message}); using the Federal Register notice.`);
    const notice = await federalRegisterNotice(source.year);
    html = await fetchText(notice.url);
    usedUrl = notice.page;
  }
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
    files: [{ url: usedUrl, bytes: html.length, sha256: sha256(new TextEncoder().encode(html)) }],
    path: "/data/poverty/",
    license: source.license,
    notes: source.notes,
  });
}
