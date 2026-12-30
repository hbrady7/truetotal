/**
 * The code lookup: what a code means (in our words, or CMS's for HCPCS Level
 * II), what Medicare pays for it, and the coding edits that apply. Runs in the
 * browser on the same public data files as the bill checker; nothing about
 * the person is sent (files are fetched by code prefix only).
 */
import { browserFetcher, type Fetcher, loadRuleData, ncciActiveOn } from "@/lib/data/loader";
import type { BillLine, CaseDocument } from "@/lib/model";
import { newId } from "@/lib/model/constants";
import { READER_VERSION } from "@/lib/reader/version";
import { codeKind, type CodeKind, CPT_FAMILIES, COMMON_CPT, describeCode } from "./describe";

export type PriceRow = { label: string; cents: number; basis: string; local: boolean };
export type EditPair = { code: string; description: string | null; modifierCanAllow: boolean };
export type CodeDetails = {
  code: string;
  kind: CodeKind;
  description: string | null;
  /** "cms" when the description is CMS's own (HCPCS Level II), "ours" otherwise. */
  descriptionSource: "cms" | "ours";
  /** Whether Medicare's 2026 or 2027 fee schedules list the code. */
  listed: boolean | undefined;
  hcpcsStatus?: { added?: string; terminated?: string };
  prices: PriceRow[];
  mue: { setting: string; maxUnits: number; why: string }[];
  ncci: { setting: string; total: number; pairs: EditPair[] }[];
  dataVersions: Record<string, string>;
};

const MUE_WHY: Record<number, string> = {
  1: "a claim line limit: more units on one line is rejected",
  2: "a firm per-day limit based on how the code is defined or on policy",
  3: "a per-day limit based on clinical judgment; more can be paid with records showing it was needed",
};

function iso(d: Date) {
  return d.toISOString().slice(0, 10);
}

function caseFor(code: string, today: string, zip?: string): { documents: CaseDocument[]; answers: { zip?: string } } {
  const line = (revenueCode?: string): BillLine => ({
    id: newId("line"),
    docId: "lookup",
    date: today,
    revenueCode,
    code,
    modifiers: [],
    description: "",
    units: 1,
    amountCents: 0,
    kind: "charge",
    confidence: 1,
    fieldConfidence: {},
    flags: {},
  });
  const doc = (provider: string, revenueCode?: string): CaseDocument => ({
    id: newId("doc"),
    name: "Code lookup",
    kind: "itemized_bill",
    source: "manual",
    pageCount: 0,
    header: { provider, totals: {} },
    lines: [line(revenueCode)],
    readerVersion: READER_VERSION,
    readAt: new Date().toISOString(),
    notes: [],
  });
  // One hospital bill and one doctor's bill, so both sets of edits and prices load.
  // A ZIP code (only for the local price) loads the matching Medicare payment area.
  return { documents: [doc("Example Hospital", "0300"), doc("Example Physicians Group")], answers: zip && /^\d{5}$/.test(zip) ? { zip } : {} };
}

export function normalizeCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}

export async function lookupCode(raw: string, zip?: string, fetchJson: Fetcher = browserFetcher, now = new Date()): Promise<CodeDetails> {
  const code = normalizeCode(raw);
  const kind = codeKind(code);
  const today = iso(now);
  if (kind === "revenue" || kind === "unknown") {
    return { code, kind, description: describeCode(code), descriptionSource: "ours", listed: undefined, prices: [], mue: [], ncci: [], dataVersions: {} };
  }
  const c = caseFor(code, today, zip);
  const data = await loadRuleData(c, fetchJson);
  const [hospitalLine, doctorLine] = [c.documents[0]!.lines[0]!, c.documents[1]!.lines[0]!];

  let hcpcsLong: string | undefined;
  let hcpcsStatus: CodeDetails["hcpcsStatus"];
  if (kind === "hcpcs") {
    const shard = (await fetchShard(fetchJson, data.versions.hcpcs, code[0]!)) as Record<string, [string, string, string, string]> | null;
    const row = shard?.[code];
    if (row) {
      hcpcsLong = row[1] || row[0];
      hcpcsStatus = { added: dateOf(row[2]), terminated: dateOf(row[3]) };
    }
  }

  const prices: PriceRow[] = [];
  const doctor = data.medicarePrice?.(doctorLine, "professional", zip);
  if (doctor) prices.push({ label: doctor.source === "clfs" ? "Medicare lab fee" : doctor.source === "asp" ? "Medicare drug payment limit" : "Medicare, doctor or practitioner", cents: doctor.cents, basis: doctor.basis, local: Boolean(doctor.local) });
  const hospital = data.medicarePrice?.(hospitalLine, "outpatient_hospital", zip);
  if (hospital && hospital.source === "opps") prices.push({ label: "Medicare, hospital outpatient", cents: hospital.cents, basis: hospital.basis, local: false });

  const mue: CodeDetails["mue"] = [];
  for (const [setting, label] of [["professional", "Doctor or practitioner"], ["outpatient_hospital", "Hospital outpatient"]] as const) {
    const entry = data.mue?.(code, setting);
    if (entry) mue.push({ setting: label, maxUnits: entry.max, why: MUE_WHY[entry.indicator] ?? "a per-day limit" });
  }

  const ncci: CodeDetails["ncci"] = [];
  for (const [setting, label] of [["professional", "Doctor or practitioner"], ["outpatient_hospital", "Hospital outpatient"]] as const) {
    const edits = (data.ncci?.(code, setting) ?? []).filter((e) => ncciActiveOn(e, today));
    if (edits.length === 0) continue;
    ncci.push({
      setting: label,
      total: edits.length,
      pairs: edits.slice(0, 12).map((e) => ({ code: e.column2, description: describeCode(e.column2), modifierCanAllow: e.modifierAllowed })),
    });
  }

  const year = now.getFullYear();
  const listed = data.knownCode?.(code, year >= 2027 ? 2027 : 2026);
  return {
    code,
    kind,
    description: describeCode(code, hcpcsLong),
    descriptionSource: kind === "hcpcs" && hcpcsLong ? "cms" : "ours",
    listed,
    hcpcsStatus,
    prices,
    mue,
    ncci,
    dataVersions: data.versions,
  };
}

function dateOf(yyyymmdd: string | undefined): string | undefined {
  return yyyymmdd && /^\d{8}$/.test(yyyymmdd) ? `${yyyymmdd.slice(0, 4)}-${yyyymmdd.slice(4, 6)}-${yyyymmdd.slice(6, 8)}` : undefined;
}

async function fetchShard(fetchJson: Fetcher, version: string | undefined, letter: string) {
  return version ? fetchJson(`/data/hcpcs/${version}/${letter}.json`) : null;
}

export type SearchHit = { code: string; text: string; source: "ours" | "cms"; range?: string };

function words(query: string): string[] {
  return query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 2);
}

function matches(text: string, terms: string[]): boolean {
  const t = text.toLowerCase();
  return terms.every((w) => t.includes(w));
}

/** Searches our own CPT descriptions (common codes and code families). */
export function searchCpt(query: string, limit = 20): SearchHit[] {
  const terms = words(query);
  if (terms.length === 0) return [];
  const hits: SearchHit[] = [];
  for (const [code, text] of Object.entries(COMMON_CPT)) if (matches(text, terms)) hits.push({ code, text, source: "ours" });
  for (const [from, to, text] of CPT_FAMILIES) {
    if (!matches(text, terms)) continue;
    const pad = (n: number) => String(n).padStart(5, "0");
    hits.push({ code: pad(from), text, source: "ours", range: `${pad(from)}–${pad(to)}` });
  }
  return hits.slice(0, limit);
}

let hcpcsIndex: Promise<[string, string][] | null> | null = null;

/** Searches CMS's HCPCS Level II descriptions (the index loads only when someone searches by words). */
export async function searchHcpcs(query: string, version: string, limit = 20, fetchJson: Fetcher = browserFetcher): Promise<SearchHit[]> {
  const terms = words(query);
  if (terms.length === 0) return [];
  hcpcsIndex ??= fetchJson(`/search/hcpcs-${version}.json`).then((r) => (Array.isArray(r) ? (r as [string, string][]) : null));
  const rows = (await hcpcsIndex) ?? [];
  const hits: SearchHit[] = [];
  for (const [code, text] of rows) {
    if (matches(text, terms)) hits.push({ code, text, source: "cms" });
    if (hits.length >= limit) break;
  }
  return hits;
}
