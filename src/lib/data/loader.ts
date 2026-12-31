/**
 * Loads only the static data a case needs (a few small files), in the browser
 * with fetch or in Node tests from public/. Nothing about the bill is sent:
 * requests name code prefixes like "/data/ncci/2027q1/hospital/992.json".
 */
import type { BillLine } from "@/lib/model";
import { billSetting } from "@/lib/rules/setting";
import type { CheckCase, Hospital, HospitalOwnership, MueEntry, NcciEdit, PovertyGuidelines, RuleData, Setting } from "@/lib/rules/types";
import type { StateData } from "@/lib/states/schema";

/** Returns parsed JSON, or null when the file doesn't exist. */
export type Fetcher = (path: string) => Promise<unknown | null>;

type ManifestEntry = { version: string; path: string; releases?: Record<string, string>; available?: Record<string, string[]> };
export type DataManifest = { generated: string | null; datasets: Record<string, ManifestEntry> };

type MueTable = Record<string, [number, 1 | 2 | 3, number]> & { _rationales?: string[] };
type NcciShard = { r: string[]; e: Record<string, string> };
type HcpcsShard = Record<string, [string, string, string, string]>;
type RvuShard = Record<string, [string, number, number, number, number, string, string]>;
type PfsMeta = { year: number; conversionFactor: number; localities: Record<string, [number, number, number, string, string]> };
type ZipLocality = { zip3: Record<string, string>; zip5: Record<string, string> };
type PriceEntry = { o?: [string, number]; l?: number; d?: [string, number] };
type ZipState = { zip3: Record<string, string>; zip5: Record<string, string> };
/** [CMS certification number, name, city, ZIP, ownership, type, emergency services (1/0)] */
export type HospitalRow = [string, string, string, string, string, string, number];

export const browserFetcher: Fetcher = async (path) => {
  let response: Response;
  try {
    response = await fetch(path);
  } catch {
    // Offline (and not cached): the checks that need this file are skipped.
    return null;
  }
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Couldn't load ${path} (${response.status})`);
  return response.json();
};

const isoToNcci = (iso: string) => iso.replace(/-/g, "");

/** True if the dataset published this shard (or if it doesn't list its shards). */
function published(entry: ManifestEntry, folder: string, name: string): boolean {
  const list = entry.available?.[folder];
  return entry.available ? Boolean(list?.includes(name)) : true;
}

/** Fetches a shard only if it exists, so the browser never asks for missing files. */
function shardFetcher(fetchJson: Fetcher, entry: ManifestEntry) {
  return async (folder: string, name: string): Promise<unknown | null> =>
    published(entry, folder, name) ? fetchJson(`${entry.path}${folder ? `${folder}/` : ""}${name}.json`) : null;
}

/** Parses a compact NCCI record like "36415" + "1" + "@20240101" + "~20251231" + "#2". */
export function parseNcciRecord(record: string, rationales: string[]): NcciEdit {
  const column2 = record.slice(0, 5);
  const modifierAllowed = record.charAt(5) === "1";
  const eff = /@(\d{8})/.exec(record)?.[1];
  const del = /~(\d{8})/.exec(record)?.[1];
  const r = Number(/#(\d+)/.exec(record)?.[1] ?? 0);
  const toIso = (d?: string) => (d ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : undefined);
  return { column2, modifierAllowed, effective: toIso(eff), deleted: toIso(del), rationale: rationales[r] ?? "" };
}

/** True if an edit applies on a date of service (effective through deletion, inclusive). */
export function ncciActiveOn(edit: NcciEdit, date: string | undefined): boolean {
  if (edit.effective && edit.deleted && edit.effective === edit.deleted) return false;
  if (!date) return !edit.deleted;
  if (edit.effective && isoToNcci(date) < isoToNcci(edit.effective)) return false;
  if (edit.deleted && isoToNcci(date) > isoToNcci(edit.deleted)) return false;
  return true;
}

const isCode = (c: string | undefined): c is string => typeof c === "string" && /^[0-9A-Z]{5}$/.test(c);
const isHcpcsLevel2 = (c: string) => /^[A-V]\d{4}$/.test(c);

function yearOf(line: BillLine): number | undefined {
  return line.date ? Number(line.date.slice(0, 4)) : undefined;
}

async function readManifest(fetchJson: Fetcher): Promise<DataManifest | null> {
  return (await fetchJson("/data/manifest.json")) as DataManifest | null;
}

/** The state (or territory) a ZIP code is in, from CMS's ZIP code file. */
export async function stateForZip(zip: string, fetchJson: Fetcher = browserFetcher, manifest?: DataManifest | null): Promise<string | undefined> {
  if (!/^\d{5}$/.test(zip)) return undefined;
  const m = manifest === undefined ? await readManifest(fetchJson) : manifest;
  const pfs = m?.datasets.pfs;
  if (!pfs) return undefined;
  const map = (await shardFetcher(fetchJson, pfs)("", "zip-state")) as ZipState | null;
  return map ? (map.zip5[zip] ?? map.zip3[zip.slice(0, 3)]) : undefined;
}

const OWNERSHIP = new Set<HospitalOwnership>(["np", "gov", "fed", "prop", "phys", "tribal", "other"]);

export function hospitalFromRow(row: HospitalRow, state: string): Hospital {
  const ownership = OWNERSHIP.has(row[4] as HospitalOwnership) ? (row[4] as HospitalOwnership) : "other";
  return { ccn: row[0], name: row[1], city: row[2], zip: row[3], ownership, type: row[5], emergency: row[6] === 1, state };
}

/** Every hospital CMS lists in a state, for picking the one that sent a bill. */
export async function loadHospitalList(state: string, fetchJson: Fetcher = browserFetcher): Promise<Hospital[]> {
  const manifest = await readManifest(fetchJson);
  const entry = manifest?.datasets.hospitals;
  if (!entry || !/^[A-Z]{2}$/.test(state)) return [];
  const rows = (await shardFetcher(fetchJson, entry)("", state)) as HospitalRow[] | null;
  return (rows ?? []).map((row) => hospitalFromRow(row, state));
}

export async function loadRuleData(c: CheckCase, fetchJson: Fetcher = browserFetcher): Promise<RuleData> {
  const manifest = await readManifest(fetchJson);
  const versions: Record<string, string> = {};
  if (!manifest) return { versions };
  const ds = manifest.datasets;
  for (const [name, entry] of Object.entries(ds)) versions[name] = entry.version;

  const settingsByCode = new Map<string, Set<Setting>>();
  const years = new Set<number>();
  for (const doc of c.documents) {
    const setting = billSetting(doc);
    for (const line of doc.lines) {
      if (!isCode(line.code)) continue;
      if (!settingsByCode.has(line.code)) settingsByCode.set(line.code, new Set());
      settingsByCode.get(line.code)!.add(setting);
      const y = yearOf(line);
      if (y) years.add(y);
    }
  }
  const codes = [...settingsByCode.keys()];
  const needs = (s: Setting) => [...settingsByCode.values()].some((set) => set.has(s));

  // Medically Unlikely Edits.
  const mueTables: Partial<Record<"practitioner" | "outpatient_hospital" | "dme", MueTable>> = {};
  if (ds.mue && codes.length) {
    const tables: ("practitioner" | "outpatient_hospital" | "dme")[] = ["dme"];
    if (needs("professional") || needs("unknown")) tables.push("practitioner");
    if (needs("outpatient_hospital")) tables.push("outpatient_hospital");
    const get = shardFetcher(fetchJson, ds.mue);
    await Promise.all(
      tables.map(async (t) => {
        const table = (await get("", t)) as MueTable | null;
        if (table) mueTables[t] = table;
      }),
    );
  }

  // NCCI edits, one shard per code prefix and table.
  const ncciShards = new Map<string, NcciShard | null>();
  if (ds["ncci-ptp"] && codes.length) {
    const wanted = new Set<string>();
    for (const [code, settings] of settingsByCode) {
      if (settings.has("outpatient_hospital")) wanted.add(`hospital/${code.slice(0, 3)}`);
      if (settings.has("professional")) wanted.add(`practitioner/${code.slice(0, 3)}`);
    }
    const get = shardFetcher(fetchJson, ds["ncci-ptp"]);
    await Promise.all(
      [...wanted].map(async (key) => {
        const [folder, name] = key.split("/") as [string, string];
        ncciShards.set(key, (await get(folder, name)) as NcciShard | null);
      }),
    );
  }

  // HCPCS Level II validity.
  const hcpcsShards = new Map<string, HcpcsShard | null>();
  if (ds.hcpcs) {
    const letters = new Set(codes.filter(isHcpcsLevel2).map((c2) => c2.charAt(0)));
    const get = shardFetcher(fetchJson, ds.hcpcs);
    await Promise.all(
      [...letters].map(async (letter) => {
        hcpcsShards.set(letter, (await get("", letter)) as HcpcsShard | null);
      }),
    );
  }

  // Physician fee schedule by year, plus ZIP localities.
  const pfsByYear = new Map<number, { meta: PfsMeta | null; shards: Map<string, RvuShard | null> }>();
  let zipLocality: ZipLocality | null = null;
  if (ds.pfs && codes.length) {
    const available = [2026, 2027];
    const wantedYears = new Set([...years].map((y) => (available.includes(y) ? y : y < 2026 ? 2026 : 2027)));
    if (wantedYears.size === 0) wantedYears.add(2027);
    for (const year of wantedYears) {
      const shards = new Map<string, RvuShard | null>();
      const prefixes = new Set(codes.map((c2) => c2.slice(0, 2)));
      const get = shardFetcher(fetchJson, ds.pfs);
      const [meta] = await Promise.all([
        get(String(year), "meta") as Promise<PfsMeta | null>,
        ...[...prefixes].map(async (p) => shards.set(p, (await get(String(year), `rvu-${p}`)) as RvuShard | null)),
      ]);
      pfsByYear.set(year, { meta, shards });
    }
    if (c.answers.zip && /^\d{5}$/.test(c.answers.zip)) zipLocality = (await shardFetcher(fetchJson, ds.pfs)("", "zip-locality")) as ZipLocality | null;
  }

  // Hospital outpatient, lab and drug prices.
  const priceShards = new Map<string, Record<string, PriceEntry> | null>();
  if (ds.prices && codes.length) {
    const prefixes = new Set(codes.map((c2) => c2.slice(0, 2)));
    const get = shardFetcher(fetchJson, ds.prices);
    await Promise.all([...prefixes].map(async (p) => priceShards.set(p, (await get("", p)) as Record<string, PriceEntry> | null)));
  }

  const mue = (code: string, setting: Setting): MueEntry | undefined => {
    const order: ("practitioner" | "outpatient_hospital" | "dme")[] =
      setting === "outpatient_hospital" ? ["outpatient_hospital", "dme"] : setting === "inpatient" ? [] : ["practitioner", "dme"];
    for (const t of order) {
      const table = mueTables[t];
      const entry = table?.[code];
      if (entry) return { max: entry[0], indicator: entry[1], rationale: table._rationales?.[entry[2]] ?? "" };
    }
    return undefined;
  };

  const ncci = (column1: string, setting: Setting): NcciEdit[] | undefined => {
    const table = setting === "outpatient_hospital" ? "hospital" : setting === "professional" ? "practitioner" : null;
    if (!table) return undefined;
    const shard = ncciShards.get(`${table}/${column1.slice(0, 3)}`);
    const records = shard?.e[column1];
    if (shard === undefined) return undefined;
    return records ? records.split(",").map((r) => parseNcciRecord(r, shard!.r)) : [];
  };

  const hcpcsValidOn = (code: string, date: string): boolean | undefined => {
    if (!isHcpcsLevel2(code)) return undefined;
    const shard = hcpcsShards.get(code.charAt(0));
    if (!shard) return undefined;
    const entry = shard[code];
    if (!entry) return undefined;
    const d = isoToNcci(date);
    if (entry[2] && d < entry[2]) return false;
    if (entry[3] && d > entry[3]) return false;
    return true;
  };

  const knownCode = (code: string, year: number): boolean | undefined => {
    const y = pfsByYear.get(year) ?? pfsByYear.values().next().value;
    if (!y) return undefined;
    const shard = y.shards.get(code.slice(0, 2));
    if (shard === undefined) return undefined;
    if (shard?.[code]) return true;
    const price = priceShards.get(code.slice(0, 2))?.[code];
    return Boolean(price) || false;
  };

  // The person's state from their ZIP code, and our researched state rights for it.
  let state: RuleData["state"];
  if (c.answers.zip && /^\d{5}$/.test(c.answers.zip)) {
    const code = await stateForZip(c.answers.zip, fetchJson, manifest);
    if (code) {
      const stateFile = ds.states ? ((await shardFetcher(fetchJson, ds.states)("", code)) as StateData | null) : null;
      state = { code, data: stateFile };
    }
  }

  // The hospital the person picked from CMS's list.
  let hospital: Hospital | undefined;
  const picked = c.answers.hospital;
  if (ds.hospitals && picked && /^[A-Z]{2}$/.test(picked.state)) {
    const rows = (await shardFetcher(fetchJson, ds.hospitals)("", picked.state)) as HospitalRow[] | null;
    const row = rows?.find((r) => r[0] === picked.ccn);
    if (row) hospital = hospitalFromRow(row, picked.state);
  }

  // Poverty guidelines, only when the person gave their household size or income.
  let poverty: PovertyGuidelines | undefined;
  if (ds.poverty && (c.answers.householdSize !== undefined || c.answers.annualIncomeCents !== undefined)) {
    poverty = ((await shardFetcher(fetchJson, ds.poverty)("", ds.poverty.version)) as PovertyGuidelines | null) ?? undefined;
  }

  const FACILITY_EM = /^992(2[1-9]|3[0-9])$|^9928[1-5]$/;

  const medicarePrice = (line: BillLine, setting: Setting, zip?: string) => {
    const price = medicareUnitPrice(line, setting, zip);
    // The price covers every unit on the line, so the label says so.
    return price && line.units > 1 ? { ...price, basis: `${price.basis}, for ${line.units} units` } : price;
  };

  const medicareUnitPrice = (line: BillLine, setting: Setting, zip?: string) => {
    const code = line.code;
    if (!isCode(code) || setting === "inpatient") return undefined;
    const units = line.units > 0 ? line.units : 1;
    const price = priceShards.get(code.slice(0, 2))?.[code];
    if (price?.l) return { cents: Math.round(price.l * units), basis: "Medicare lab fee schedule (national)", source: "clfs" };
    if (price?.d && price.d[1] > 0) return { cents: Math.round(price.d[1] * units), basis: `Medicare drug payment limit per ${price.d[0]}`, source: "asp" };
    if (setting === "outpatient_hospital") {
      const o = price?.o;
      if (o && o[1] > 0) return { cents: Math.round(o[1] * units), basis: "Medicare hospital outpatient rate (national)", source: "opps" };
      return undefined;
    }
    const year = yearOf(line);
    const y = (year && pfsByYear.get(year)) || pfsByYear.values().next().value;
    if (!y?.meta) return undefined;
    const rvu = y.shards.get(code.slice(0, 2))?.[code];
    if (!rvu || !["A", "R", "T"].includes(rvu[0])) return undefined;
    let gpci: [number, number, number] = [1, 1, 1];
    let place = "national";
    if (zip && zipLocality) {
      const key = zipLocality.zip5[zip] ?? zipLocality.zip3[zip.slice(0, 3)];
      const loc = key ? y.meta.localities[key] : undefined;
      if (loc) {
        gpci = [loc[0], loc[1], loc[2]];
        place = "your area";
      }
    }
    const facility = FACILITY_EM.test(code);
    const pe = facility ? rvu[3] : rvu[2];
    const dollars = (rvu[1] * gpci[0] + pe * gpci[1] + rvu[4] * gpci[2]) * y.meta.conversionFactor;
    if (!(dollars > 0)) return undefined;
    return { cents: Math.round(dollars * 100 * units), basis: `Medicare physician fee (${place}, ${y.meta.year})`, source: "pfs", local: place === "your area" };
  };

  return { versions, mue, ncci, hcpcsValidOn, knownCode, medicarePrice, state, hospital, poverty };
}

/** The current HHS poverty guidelines, or null if we don't have them. */
export async function loadPoverty(fetchJson: Fetcher = browserFetcher): Promise<PovertyGuidelines | null> {
  const manifest = await readManifest(fetchJson);
  const entry = manifest?.datasets.poverty;
  if (!entry) return null;
  return ((await shardFetcher(fetchJson, entry)("", entry.version)) as PovertyGuidelines | null) ?? null;
}

/** One state's researched rights (complaint contacts and laws), or null if we don't have it. */
export async function loadStateRights(code: string, fetchJson: Fetcher = browserFetcher): Promise<StateData | null> {
  if (!/^[A-Z]{2}$/.test(code)) return null;
  const manifest = await readManifest(fetchJson);
  const entry = manifest?.datasets.states;
  if (!entry) return null;
  return ((await shardFetcher(fetchJson, entry)("", code)) as StateData | null) ?? null;
}
