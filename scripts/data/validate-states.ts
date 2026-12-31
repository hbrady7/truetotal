/**
 * Validates data/states/*.json against the schema and the research rules:
 * official sources only, one file per state, matching codes.
 *   npx tsx scripts/data/validate-states.ts [--require-all]
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { STATE_CODES, StateDataSchema } from "../../src/lib/states/schema";

const DIR = path.join("data", "states");
// Secondary sources may guide research but are never cited.
const BLOCKED = /(^|\.)(kff\.org|ncsl\.org|commonwealthfund\.org|justia\.com|findlaw\.com|casetext\.com|wikipedia\.org|nolo\.com|lawinsider\.com|law\.cornell\.edu|healthaffairs\.org|georgetown\.edu|ballotpedia\.org|pinnaclehealthcare|medicaldebt|debt\.org|consumerfinance\.org)$/i;
const OFFICIAL = /(\.gov|\.us)$/i;
// Official state publishers without a .gov address, each confirmed by hand:
// oscn.net is the Oklahoma State Courts Network, which publishes the Oklahoma Statutes;
// mainelegislature.org is the Maine Legislature's own domain (linked from legislature.maine.gov);
// attorneygenerallynnfitch.com is where Mississippi's ago.state.ms.us redirects.
const KNOWN_OFFICIAL = /(^|\.)(oscn\.net|mainelegislature\.org|attorneygenerallynnfitch\.com)$/i;

const problems: string[] = [];
const warnings: string[] = [];
const files = existsSync(DIR) ? readdirSync(DIR).filter((f) => f.endsWith(".json")) : [];

for (const file of files) {
  const code = file.replace(/\.json$/, "").toUpperCase();
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(path.join(DIR, file), "utf8"));
  } catch {
    problems.push(`${file}: not valid JSON`);
    continue;
  }
  const result = StateDataSchema.safeParse(raw);
  if (!result.success) {
    for (const issue of result.error.issues.slice(0, 8)) problems.push(`${file}: ${issue.path.join(".")}: ${issue.message}`);
    continue;
  }
  const data = result.data;
  if (data.state !== code) problems.push(`${file}: "state" is ${data.state}, expected ${code}`);
  const urls = JSON.stringify(data).match(/https?:\/\/[^"]+/g) ?? [];
  for (const url of urls) {
    const host = new URL(url).hostname;
    if (BLOCKED.test(host)) problems.push(`${file}: cites a secondary source (${host})`);
    else if (!OFFICIAL.test(host) && !KNOWN_OFFICIAL.test(host)) warnings.push(`${file}: check that ${host} is an official state source`);
  }
}

const missing = STATE_CODES.filter((c) => !files.includes(`${c.toLowerCase()}.json`));
if (process.argv.includes("--require-all") && missing.length) problems.push(`Missing states: ${missing.join(", ")}`);

for (const w of [...new Set(warnings)]) console.warn(`warning: ${w}`);
if (problems.length) {
  console.error(`State data validation failed:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
  process.exit(1);
}
console.log(`State data validation passed: ${files.length} of ${STATE_CODES.length} jurisdictions${missing.length ? ` (missing ${missing.length})` : ""}.`);
