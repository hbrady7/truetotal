/**
 * Seeded-error eval for the core rules (C.5 targets): "likely mistake"
 * findings at least 90% precise, and at most 5% of clean bills with a false
 * finding. Bills go through the whole pipeline: render a PDF, read it on the
 * "device", then run the rules with the published data.
 *
 *   npx tsx evals/rules.ts --set tune      (seeds 7001+)
 *   npx tsx evals/rules.ts --set holdout   (seeds 970001+, never tuned against)
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { addDays } from "../src/lib/dates";
import { loadRuleData, type Fetcher } from "../src/lib/data/loader";
import type { CaseDocument } from "../src/lib/model";
import { readPages } from "../src/lib/reader";
import { extractPdfText, type PdfJsLike } from "../src/lib/reader/pdf";
import { runRules } from "../src/lib/rules/engine";
import type { CheckCase, Finding } from "../src/lib/rules/types";
import { CATALOG } from "../tests/synth/catalog";
import { alignBillWithEob, buildEob, pickEobStyle, renderEob } from "../tests/synth/eob";
import { cleanScenario, plantError, possibleErrors, scenarioDoc, type ErrorKind } from "../tests/synth/errors";
import { Rng } from "../tests/synth/random";
import { pickStyle, renderBill } from "../tests/synth/render";
import { buildScenario } from "../tests/synth/scenario";

const SETS = { tune: { seed: 7001, count: 160 }, holdout: { seed: 970_001, count: 120 } } as const;
const pdfjs = { getDocument } as unknown as PdfJsLike;
const standardFontDataUrl = path.join(process.cwd(), "node_modules", "pdfjs-dist", "standard_fonts") + path.sep;

export const fsFetcher: Fetcher = async (p) => {
  const file = path.join("public", p);
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
};

/** HCPCS codes whose last valid date is in 2023–2025, to plant as out-of-date codes. */
function endedHcpcsCodes(): string[] {
  const manifest = JSON.parse(readFileSync("public/data/manifest.json", "utf8"));
  const dir = path.join("public", manifest.datasets.hcpcs.path);
  const out: string[] = [];
  for (const file of readdirSync(dir)) {
    const shard = JSON.parse(readFileSync(path.join(dir, file), "utf8")) as Record<string, [string, string, string, string]>;
    for (const [code, entry] of Object.entries(shard)) if (entry[3] && entry[3] >= "20230101" && entry[3] <= "20241231") out.push(code);
  }
  return out.sort();
}

type Planted = ErrorKind | "EOB-01";

type DocResult = {
  seed: number;
  planted: Planted | null;
  plantedLines: string[];
  findings: { ruleId: string; confidence: string; lineIds: string[]; matchesPlanted: boolean }[];
  detected: boolean;
  falseFindings: string[];
};

const ACTIONABLE = new Set(["likely_mistake", "worth_asking"]);

function matchesPlanted(f: Finding, planted: Planted | null, plantedLines: string[]): boolean {
  if (!planted || f.ruleId !== planted) return false;
  if (planted === "MATH-01" || planted === "EOB-01") return true;
  const ids = f.evidence.flatMap((e) => e.lineIds);
  return ids.some((id) => plantedLines.includes(id));
}

async function main() {
  const setName = (process.argv[process.argv.indexOf("--set") + 1] ?? "tune") as keyof typeof SETS;
  const set = SETS[setName] ?? SETS.tune;
  const ended = endedHcpcsCodes();
  const catalogCodes = [...new Set(CATALOG.flatMap((i) => (i.code ? [i.code] : [])))];

  // Load data once for every code the generator can produce, on both years.
  const universe: CaseDocument = {
    ...scenarioDoc(buildScenario(1)),
    id: "u",
    // No stay dates: an inpatient-looking reference document would skip the outpatient NCCI tables.
    header: { totals: {} },
    lines: [...catalogCodes, ...ended].flatMap((code, i) =>
      ["2025-06-01", "2026-06-01"].map((date, j) => ({
        id: `u${i}-${j}`,
        docId: "u",
        date,
        code,
        revenueCode: "0450",
        modifiers: [],
        description: "",
        units: 1,
        amountCents: 100,
        kind: "charge" as const,
        confidence: 1,
        fieldConfidence: {},
        flags: {},
      })),
    ),
  };
  const professionalUniverse = { ...universe, id: "p", lines: universe.lines.map((l) => ({ ...l, revenueCode: undefined, docId: "p" })) };
  const genData = await loadRuleData({ documents: [universe, professionalUniverse], answers: {} }, fsFetcher);

  const results: DocResult[] = [];
  for (let i = 0; i < set.count; i += 1) {
    const seed = set.seed + i;
    const rng = new Rng(seed * 13 + 5);
    let scenario = cleanScenario(buildScenario(seed), genData);
    if (scenario.lines.length === 0) continue;
    // About half of the bills from private insurers come with their EOB, which then has to match.
    const eobRng = new Rng(seed * 23 + 9);
    const privatePlan = Boolean(scenario.insurance && !/medicare|medicaid/i.test(scenario.insurance.name));
    let withEob = privatePlan && scenario.lines.length <= 12 && eobRng.chance(0.5);
    let planted: Planted | null = null;
    if (i % 2 === 1) {
      const kinds: Planted[] = [...possibleErrors(scenario), ...(withEob ? (["EOB-01"] as const) : [])];
      for (const kind of rng.shuffle(kinds)) {
        if (kind === "EOB-01") {
          planted = kind;
          break;
        }
        const next = plantError(scenario, kind, genData, rng, kind === "CODE-01" ? ended : catalogCodes);
        if (next) {
          scenario = next;
          planted = kind;
          break;
        }
      }
    }
    // Lining the bill up with an EOB resets its totals, which would hide a planted math error.
    if (planted === "MATH-01" || scenario.lines.length > 14) withEob = false;
    let eobDoc: CaseDocument | null = null;
    if (withEob) {
      const eobTruth = buildEob(scenario, eobRng, pickEobStyle(eobRng), { network: "in", denied: false });
      scenario = alignBillWithEob(scenario, eobTruth, planted === "EOB-01" ? eobRng.pick([2500, 10000, 30000]) : 0);
      const eobText = await extractPdfText(pdfjs, await renderEob(eobTruth, scenario), { extraParams: { standardFontDataUrl } });
      eobDoc = readPages(eobText.pages, { name: `${eobTruth.id}.pdf`, source: "pdf-text", now: new Date("2026-12-28T12:00:00Z") });
    }
    // Planted out-of-stay dates must stay after discharge even if a style prints dates once per day.
    const style = { ...pickStyle(new Rng(seed * 31 + 7), scenario), dateOncePerDay: false, paymentLinesInDetail: false };
    if (scenario.encounter === "lab_only" || style.layout === "summary_bill") style.layout = "hospital_itemized";
    const { bytes, truth } = await renderBill(scenario, style);
    const text = await extractPdfText(pdfjs, bytes, { extraParams: { standardFontDataUrl } });
    const doc = readPages(text.pages, { name: `${scenario.id}.pdf`, source: "pdf-text", now: new Date("2026-12-28T12:00:00Z") });
    const plantedLines = (scenario.seededErrors[0]?.lineIndexes ?? []).map((index) => doc.lines[index]?.id ?? "");
    const c: CheckCase = { documents: eobDoc ? [doc, eobDoc] : [doc], answers: eobDoc ? { coverage: "employer_or_marketplace" } : {} };
    const data = await loadRuleData(c, fsFetcher);
    const findings = runRules(c, data, addDays("2026-12-28", 0)).filter((f) => ACTIONABLE.has(f.confidence));
    const detected = planted ? findings.some((f) => matchesPlanted(f, planted, plantedLines)) : true;
    const falseFindings = findings.filter((f) => !matchesPlanted(f, planted, plantedLines)).map((f) => `${f.ruleId} [${f.confidence}] ${f.summary}`);
    results.push({
      seed,
      planted,
      plantedLines,
      findings: findings.map((f) => ({ ruleId: f.ruleId, confidence: f.confidence, lineIds: f.evidence.flatMap((e) => e.lineIds), matchesPlanted: matchesPlanted(f, planted, plantedLines) })),
      detected,
      falseFindings,
    });
    void truth;
  }

  const clean = results.filter((r) => !r.planted);
  const seeded = results.filter((r) => r.planted);
  const likely = results.flatMap((r) => r.findings.filter((f) => f.confidence === "likely_mistake").map((f) => ({ r, f })));
  const likelyCorrect = likely.filter(({ f }) => f.matchesPlanted);
  const perRule: Record<string, { planted: number; detected: number }> = {};
  for (const r of seeded) {
    const entry = (perRule[r.planted!] ??= { planted: 0, detected: 0 });
    entry.planted += 1;
    if (r.detected) entry.detected += 1;
  }
  const report = {
    eval: "rules-seeded-errors",
    set: setName,
    bills: results.length,
    cleanBills: clean.length,
    seededBills: seeded.length,
    likelyPrecision: likely.length ? Number((likelyCorrect.length / likely.length).toFixed(4)) : 1,
    likelyFindings: likely.length,
    cleanFalseFindingRate: Number((clean.filter((r) => r.falseFindings.length > 0).length / Math.max(1, clean.length)).toFixed(4)),
    detectionRate: Number((seeded.filter((r) => r.detected).length / Math.max(1, seeded.length)).toFixed(4)),
    perRule,
    target: { likelyPrecision: 0.9, cleanFalseFindingRate: 0.05 },
    pass: false,
    examples: results.filter((r) => r.falseFindings.length || !r.detected).slice(0, 15).map((r) => ({ seed: r.seed, planted: r.planted, detected: r.detected, falseFindings: r.falseFindings.slice(0, 3) })),
  };
  report.pass = report.likelyPrecision >= 0.9 && report.cleanFalseFindingRate <= 0.05;
  mkdirSync(path.join("evals", "reports"), { recursive: true });
  writeFileSync(path.join("evals", "reports", `rules-${setName}.json`), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ ...report, examples: report.examples.length }, null, 2));
  if (process.argv.includes("--show")) console.log(JSON.stringify(report.examples, null, 2));
  if (!report.pass) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) await main();
