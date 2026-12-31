/**
 * Scores the on-device reader on synthetic Explanation of Benefits PDFs
 * (D.2 target applied to EOBs: at least 97% of lines exactly right).
 *
 *   npx tsx evals/reader-eob.ts --set tune      (seeds 5001+)
 *   npx tsx evals/reader-eob.ts --set holdout   (seeds 950001+, never tuned against)
 *
 * A line is "exactly right" when every column printed on the EOB matches.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import type { EobLine } from "../src/lib/model";
import { readPages } from "../src/lib/reader";
import { extractPdfText, type PdfJsLike } from "../src/lib/reader/pdf";
import { buildEob, pickEobStyle, renderEob, type EobColumn, type EobTruth, type EobTruthLine } from "../tests/synth/eob";
import { Rng } from "../tests/synth/random";
import { buildScenario } from "../tests/synth/scenario";
import { normalizeText } from "./reader-text";

export const EOB_SETS = { tune: { seed: 5001, count: 60 }, holdout: { seed: 950_001, count: 40 } } as const;
const pdfjs = { getDocument } as unknown as PdfJsLike;
const standardFontDataUrl = path.join(process.cwd(), "node_modules", "pdfjs-dist", "standard_fonts") + path.sep;

const FIELD_FOR: Partial<Record<EobColumn, keyof EobTruthLine & keyof EobLine>> = {
  billed: "billedCents",
  allowed: "allowedCents",
  planPaid: "planPaidCents",
  deductible: "deductibleCents",
  copay: "copayCents",
  coinsurance: "coinsuranceCents",
  notCovered: "notCoveredCents",
  owe: "patientResponsibilityCents",
};

export function eobLineMismatches(truth: EobTruthLine, got: EobLine, columns: EobColumn[], upperCase: boolean): string[] {
  const out: string[] = [];
  if (columns.includes("date") && truth.date !== got.date) out.push(`date ${truth.date} vs ${got.date}`);
  if (columns.includes("code") && (truth.code ?? "") !== (got.code ?? "")) out.push(`code ${truth.code} vs ${got.code}`);
  if (columns.includes("desc")) {
    const want = normalizeText(upperCase ? truth.description.toUpperCase() : truth.description);
    if (want !== normalizeText(got.description)) out.push(`desc "${want}" vs "${got.description}"`);
  }
  for (const column of columns) {
    const field = FIELD_FOR[column];
    if (field && truth[field] !== got[field]) out.push(`${column} ${truth[field]} vs ${got[field]}`);
  }
  return out;
}

async function main() {
  const setName = (process.argv[process.argv.indexOf("--set") + 1] ?? "tune") as keyof typeof EOB_SETS;
  const set = EOB_SETS[setName] ?? EOB_SETS.tune;
  let truthLines = 0;
  let readLines = 0;
  let exact = 0;
  const header = { kind: 0, claim: 0, provider: 0, date: 0, network: 0, owe: 0, denied: 0 };
  let docs = 0;
  const problems: { id: string; variant: number; problems: string[] }[] = [];
  for (let i = 0; i < set.count; i += 1) {
    const seed = set.seed + i;
    const scenario = buildScenario(seed);
    if (!scenario.lines.some((l) => l.kind === "charge")) continue;
    const rng = new Rng(seed * 19 + 1);
    const style = pickEobStyle(rng);
    const truth: EobTruth = buildEob(scenario, rng, style);
    const bytes = await renderEob(truth, scenario);
    const text = await extractPdfText(pdfjs, bytes, { extraParams: { standardFontDataUrl } });
    const doc = readPages(text.pages, { name: `${truth.id}.pdf`, source: "pdf-text", now: new Date("2026-12-28T12:00:00Z") });
    docs += 1;
    const eob = doc.eob;
    const issues: string[] = [];
    if (doc.kind === "eob") header.kind += 1;
    else issues.push(`kind ${doc.kind}`);
    const got = eob?.lines ?? [];
    truthLines += truth.lines.length;
    readLines += got.length;
    truth.lines.forEach((t, k) => {
      const g = got[k];
      if (!g) return issues.push(`missed line ${k}`);
      const diffs = eobLineMismatches(t, g, truth.columns, style.upperCase);
      if (diffs.length === 0) exact += 1;
      else issues.push(`line ${k}: ${diffs.join("; ")}`);
    });
    if (got.length > truth.lines.length) issues.push(`${got.length - truth.lines.length} extra lines`);
    const check = (key: keyof typeof header, ok: boolean, detail: string) => {
      if (ok) header[key] += 1;
      else issues.push(detail);
    };
    check("claim", eob?.claimNumber === truth.claimNumber, `claim ${truth.claimNumber} vs ${eob?.claimNumber}`);
    check("provider", normalizeText(eob?.providerName ?? "") === normalizeText(truth.providerName), `provider ${truth.providerName} vs ${eob?.providerName}`);
    check("date", eob?.statementDate === truth.statementDate, `date ${truth.statementDate} vs ${eob?.statementDate}`);
    check("network", eob?.networkStatus === truth.networkStatus, `network ${truth.networkStatus} vs ${eob?.networkStatus}`);
    check("owe", eob?.totals.patientResponsibilityCents === truth.totals.patientResponsibilityCents, `owe ${truth.totals.patientResponsibilityCents} vs ${eob?.totals.patientResponsibilityCents}`);
    check("denied", Boolean(eob?.denied) === truth.denied, `denied ${truth.denied} vs ${eob?.denied}`);
    if (issues.length) problems.push({ id: truth.id, variant: style.variant, problems: issues.slice(0, 6) });
  }
  const rate = (n: number) => Number((n / Math.max(1, docs)).toFixed(4));
  const report = {
    eval: "reader-eob-pdf",
    set: setName,
    documents: docs,
    lines: truthLines,
    exactLineRecall: Number((exact / Math.max(1, truthLines)).toFixed(4)),
    exactLinePrecision: Number((exact / Math.max(1, readLines)).toFixed(4)),
    headerAccuracy: Object.fromEntries(Object.entries(header).map(([k, v]) => [k, rate(v)])),
    target: { exactLineRecall: 0.97, exactLinePrecision: 0.97, header: 0.95 },
    pass: false,
    worst: problems.slice(0, 12),
  };
  report.pass =
    report.exactLineRecall >= 0.97 && report.exactLinePrecision >= 0.97 && Object.values(report.headerAccuracy).every((v) => v >= 0.95);
  mkdirSync(path.join("evals", "reports"), { recursive: true });
  writeFileSync(path.join("evals", "reports", `reader-eob-${setName}.json`), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ ...report, worst: report.worst.length }, null, 2));
  if (process.argv.includes("--show")) for (const w of report.worst) console.log(w.id, `variant ${w.variant}`, "\n  " + w.problems.join("\n  "));
  if (!report.pass) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) await main();
