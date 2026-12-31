#!/usr/bin/env node
/**
 * Data release watch (monthly job): looks at each dataset's official page for a newer release
 * than the one in data/sources/<name>.json. When it finds one, it updates the source record
 * (with --update), so the dataset's own job can download, transform and validate it.
 * Usage: node scripts/jobs/data-releases.mjs [report.md] [--update]
 * Prints `updated=<names>` and `unchecked=<count>` for the workflow.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const out = args.find((a) => !a.startsWith("--"));
const update = args.includes("--update");
const USER_AGENT = "TrueTotal data job (https://github.com/hbrady7/truetotal; public data only)";
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const QUARTER_MONTH = { 1: "01", 2: "04", 3: "07", 4: "10" };
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const quarterOfMonth = (month) => Math.floor(MONTHS.indexOf(month.toLowerCase()) / 3) + 1;

async function fetchText(url) {
  const response = await fetch(url, { headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/json" }, signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response.text();
}

/** Every link on a page as an absolute URL. CMS wraps CPT files in /license/ama?file=. */
export function linksOf(html, base) {
  return [...html.matchAll(/href="([^"]+)"/g)].map((m) => {
    const href = m[1].replace(/&amp;/g, "&");
    const wrapped = /[?&]file=([^&]+)/.exec(href);
    try {
      return new URL(wrapped && href.includes("/license/") ? decodeURIComponent(wrapped[1]) : href, base).href;
    } catch {
      return "";
    }
  });
}

const newest = (items, key) => [...items].sort((a, b) => (key(a) < key(b) ? 1 : key(a) > key(b) ? -1 : 0))[0];

// Each finder returns { latest, changes } where changes is a partial source record, or null when up to date.
const finders = {
  async hcpcs(source) {
    const found = linksOf(await fetchText(source.page), source.page)
      .map((url) => ({ url, m: /\/(january|april|july|october)-(\d{4})-alpha-numeric-hcpcs-files?\.zip$/i.exec(url) }))
      .filter((x) => x.m)
      .map(({ url, m }) => ({ url, version: `${m[2]}q${quarterOfMonth(m[1])}`, from: `${m[2]}-${QUARTER_MONTH[quarterOfMonth(m[1])]}-01` }));
    const top = newest(found, (x) => x.version);
    if (!top) throw new Error("no HCPCS file links on the page");
    return { latest: top.version, changes: top.version > source.version ? { version: top.version, effectiveFrom: top.from, url: top.url } : null };
  },

  async mue(source) {
    const tables = { practitioner: "practitioner-services", outpatient_hospital: "facility-outpatient-hospital-services", dme: "dme-supplier-services" };
    const byQuarter = new Map();
    for (const url of linksOf(await fetchText(source.page), source.page)) {
      const m = /medicare-ncci-q(\d)-(\d{4})-([a-z-]+)-mue-table\.zip$/i.exec(url);
      const table = m && Object.keys(tables).find((t) => tables[t] === m[3]);
      if (!table) continue;
      const version = `${m[2]}q${m[1]}`;
      byQuarter.set(version, { ...(byQuarter.get(version) ?? {}), [table]: url });
    }
    const complete = [...byQuarter].filter(([, files]) => Object.keys(tables).every((t) => files[t]));
    const top = newest(complete, ([v]) => v);
    if (!top) throw new Error("no complete set of MUE tables on the page");
    const [version, files] = top;
    return { latest: version, changes: version > source.version ? { version, effectiveFrom: `${version.slice(0, 4)}-${QUARTER_MONTH[version.slice(5)]}-01`, files } : null };
  },

  async "ncci-ptp"(source) {
    const groups = new Map();
    for (const url of linksOf(await fetchText(source.page), source.page)) {
      const m = /medicare-ncci-(?:q(\d)-(\d{4})|(\d{4})-?q(\d))-(hospital|practitioner)-ptp-edits-cci(?:oph|pra)-v(\d+)r(\d+)-f(\d+)\.zip$/i.exec(url);
      if (!m) continue;
      const year = m[2] ?? m[3];
      const quarter = m[1] ?? m[4];
      const key = `${year}q${quarter}|v${m[6]}r${m[7]}`;
      const group = groups.get(key) ?? { hospital: [], practitioner: [] };
      group[m[5].toLowerCase()].push({ n: Number(m[8]), url });
      groups.set(key, group);
    }
    const complete = [...groups].filter(([, g]) => g.hospital.length && g.practitioner.length);
    const top = newest(complete, ([k]) => `${k.split("|")[0]}|${k.split("|")[1].replace(/\d+/g, (d) => d.padStart(4, "0"))}`);
    if (!top) throw new Error("no complete set of PTP edit files on the page");
    const [key, g] = top;
    const [version, release] = key.split("|");
    const files = { hospital: g.hospital.sort((a, b) => a.n - b.n).map((f) => f.url), practitioner: g.practitioner.sort((a, b) => a.n - b.n).map((f) => f.url) };
    const newer = version > source.version || (version === source.version && release !== source.release);
    return { latest: `${version} ${release}`, changes: newer ? { version, release, effectiveFrom: `${version.slice(0, 4)}-${QUARTER_MONTH[version.slice(5)]}-01`, files } : null };
  },

  async pfs(source) {
    const pages = linksOf(await fetchText(source.page), source.page)
      .map((url) => ({ url, m: /pfs-relative-value-files\/rvu(\d{2})([a-d])$/i.exec(url) }))
      .filter((x) => x.m)
      .map(({ url, m }) => ({ url, year: `20${m[1]}`, release: `RVU${m[1]}${m[2].toUpperCase()}` }));
    if (pages.length === 0) throw new Error("no RVU release pages linked");
    const newestYear = newest(pages, (p) => p.year).year;
    const years = structuredClone(source.years);
    const expectedRows = structuredClone(source.expectedRows);
    let changed = false;
    // The newest year and the one before it, since bills arrive for last year's care too.
    for (const year of [String(Number(newestYear) - 1), newestYear]) {
      const top = newest(pages.filter((p) => p.year === year), (p) => p.release);
      if (!top || years[year]?.release === top.release) continue;
      const zip = linksOf(await fetchText(top.url), top.url).find((u) => new RegExp(`rvu${top.release.slice(3).toLowerCase()}[^/]*\\.zip$`, "i").test(u));
      if (!zip) throw new Error(`no zip file on the ${top.release} page`);
      years[year] = { url: zip, release: top.release };
      expectedRows[year] ??= expectedRows[Object.keys(expectedRows).filter((k) => /^\d{4}$/.test(k)).sort().at(-1)];
      changed = true;
    }
    for (const year of Object.keys(years)) {
      if (Number(year) >= Number(newestYear) - 1) continue;
      delete years[year];
      delete expectedRows[year];
    }
    // The ZIP code to locality file, posted on its own page.
    let zipLocality = source.zipLocality;
    const zipUrl = linksOf(await fetchText(source.zipLocality.page), source.zipLocality.page).find((u) => /zip-code-carrier-locality-file[^/]*\.zip$/i.test(u));
    const dateOf = (u) => {
      const m = /(\d{2})-(\d{2})-(\d{4})\.zip$/.exec(u ?? "");
      return m ? `${m[3]}-${m[1]}-${m[2]}` : "";
    };
    if (zipUrl && dateOf(zipUrl) > dateOf(source.zipLocality.url)) {
      zipLocality = { ...zipLocality, url: zipUrl, release: `ZIP locality file updated ${dateOf(zipUrl)}` };
      changed = true;
    }
    const latestRelease = years[newestYear]?.release ?? "";
    const version = `${newestYear}${latestRelease.slice(-1).toLowerCase()}`;
    return { latest: `${Object.values(years).map((y) => y.release).join(", ")}; ${zipLocality.release}`, changes: changed ? { version, years, expectedRows, zipLocality } : null };
  },

  async prices(source) {
    const changes = {};
    const quarters = [];
    // Part B drug payment limits: one zip per quarter on the main page.
    const asp = linksOf(await fetchText(source.asp.page), source.asp.page)
      .map((url) => ({ url, m: /\/(january|april|july|october)-(\d{4})-medicare-part-b-payment-limit-files[^/]*\.zip$/i.exec(url) }))
      .filter((x) => x.m)
      .map(({ url, m }) => ({ url, q: `${m[2]}q${quarterOfMonth(m[1])}`, release: `${cap(m[1])} ${m[2]} ASP payment limits` }));
    const topAsp = newest(asp, (x) => x.q);
    if (!topAsp) throw new Error("no ASP payment limit files on the page");
    if (topAsp.url !== source.asp.url && topAsp.release !== source.asp.release) changes.asp = { ...source.asp, url: topAsp.url, release: topAsp.release };
    quarters.push(topAsp.q);
    // Clinical lab fees: one page per quarter, each with a zip.
    const clfsPages = linksOf(await fetchText(source.clfs.page), source.clfs.page)
      .map((url) => ({ url, m: /\/(\d{2})clabq(\d)$/i.exec(url) }))
      .filter((x) => x.m)
      .map(({ url, m }) => ({ url, q: `20${m[1]}q${m[2]}`, release: `CLFS CY 20${m[1]} Q${m[2]}` }));
    const topClfs = newest(clfsPages, (x) => x.q);
    if (!topClfs) throw new Error("no CLFS quarter pages linked");
    if (topClfs.release !== source.clfs.release) {
      const zip = linksOf(await fetchText(topClfs.url), topClfs.url).find((u) => /\d{2}clabq\d[^/]*\.zip$/i.test(u));
      if (!zip) throw new Error(`no zip file on the ${topClfs.release} page`);
      changes.clfs = { ...source.clfs, url: zip, release: topClfs.release };
    }
    quarters.push(topClfs.q);
    // Hospital outpatient rates: one Addendum B page per quarter (older pages have other names).
    const oppsPages = linksOf(await fetchText(source.opps.page), source.opps.page)
      .map((url) => ({ url, m: /(?:addendum-b-updates|quarterly-addenda-updates)\/(january|april|july|october)-(\d{4})(-addendum-b|-addendum)?$/i.exec(url) }))
      .filter((x) => x.m)
      .map(({ url, m }) => ({ url, q: `${m[2]}q${quarterOfMonth(m[1])}`, month: cap(m[1]), year: m[2], rank: m[3] === "-addendum-b" ? 2 : m[3] ? 1 : 0 }));
    const topOpps = newest(oppsPages, (x) => `${x.q}|${x.rank}`);
    if (!topOpps) throw new Error("no Addendum B quarter pages linked");
    if (!source.opps.release.startsWith(`${topOpps.month} ${topOpps.year}`)) {
      const zip = linksOf(await fetchText(topOpps.url), topOpps.url).find((u) => /addendum[-_ ]?b[^/]*\.zip$/i.test(u));
      if (!zip) throw new Error(`no Addendum B zip on the ${topOpps.month} ${topOpps.year} page`);
      changes.opps = { ...source.opps, url: zip, release: `${topOpps.month} ${topOpps.year} Addendum B (CY ${topOpps.year})` };
    }
    quarters.push(topOpps.q);
    const sorted = [...quarters].sort();
    const version = sorted[0] === sorted.at(-1) ? sorted[0] : `${sorted[0]}-${sorted.at(-1)}`;
    const any = Object.keys(changes).length > 0;
    return { latest: `OPPS ${topOpps.q}, CLFS ${topClfs.q}, ASP ${topAsp.q}`, changes: any ? { ...changes, version } : null };
  },

  async poverty(source) {
    let year;
    try {
      const years = [...(await fetchText(source.page)).matchAll(/\b(20\d{2}) Poverty Guidelines\b/g)].map((m) => Number(m[1]));
      if (years.length === 0) throw new Error("no poverty guideline year on the page");
      year = Math.max(...years);
    } catch {
      // ASPE sometimes refuses automated requests; HHS also publishes each update in the Federal Register.
      const next = Number(source.year) + 1;
      const query = new URLSearchParams({
        "conditions[term]": '"Annual Update of the HHS Poverty Guidelines"',
        "conditions[agencies][]": "health-and-human-services-department",
        "conditions[publication_date][gte]": `${next}-01-01`,
        per_page: "5",
      });
      query.append("fields[]", "title");
      const list = JSON.parse(await fetchText(`https://www.federalregister.gov/api/v1/documents.json?${query}`));
      year = (list.results ?? []).some((r) => r.title === "Annual Update of the HHS Poverty Guidelines") ? next : Number(source.year);
    }
    return { latest: String(year), changes: year > Number(source.year) ? { year, version: String(year) } : null };
  },

  async hospitals(source) {
    const meta = JSON.parse(await fetchText(source.metadataUrl));
    const modified = String(meta.modified ?? meta.released ?? "").slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(modified)) throw new Error("no modified date in the CMS metadata");
    return { latest: modified, changes: modified > source.version ? { version: modified } : null };
  },
};

const lines = [`Data release check on ${new Date().toISOString().slice(0, 10)}.`, ""];
const updated = [];
let unchecked = 0;
for (const [name, find] of Object.entries(finders)) {
  const file = path.join("data", "sources", `${name}.json`);
  const source = JSON.parse(readFileSync(file, "utf8"));
  try {
    const { latest, changes } = await find(source);
    if (!changes) {
      lines.push(`- **${name}**: up to date (${latest})`);
      continue;
    }
    updated.push(name);
    lines.push(`- **${name}**: new release ${latest} (we have ${source.version})${update ? ", source record updated" : ""}`);
    if (update) {
      const next = { ...source, ...changes };
      delete next.lastRun;
      writeFileSync(file, `${JSON.stringify(next, null, 2)}\n`);
    }
  } catch (error) {
    unchecked += 1;
    lines.push(`- **${name}**: couldn't check (${error.message}). Check ${source.page} by hand.`);
  }
}
lines.push("", "Each dataset's page is in data/sources/<name>.json. See docs/RUNBOOK.md, Data.");
const report = lines.join("\n");
if (out) writeFileSync(out, `${report}\n`);
else console.log(report);
console.log(`updated=${updated.join(" ")}`);
console.log(`unchecked=${unchecked}`);
