/**
 * Scores the on-device reader on synthetic text PDFs (Part G, gate 10; D.2 target:
 * at least 97% of lines exactly right).
 *
 *   npx tsx evals/reader-text.ts --set tune      (generates the set if missing)
 *   npx tsx evals/reader-text.ts --set holdout
 *
 * A line is "exactly right" when date, revenue code, code, modifiers, units,
 * amount, kind and description (ignoring case and spacing) all match.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { readPages } from "../src/lib/reader";
import { extractPdfText, type PdfJsLike } from "../src/lib/reader/pdf";
import type { BillLine, CaseDocument } from "../src/lib/model";
import { generateSet, SETS } from "../tests/synth/generate";
import type { TruthDoc } from "../tests/synth/render";

const pdfjs = { getDocument } as unknown as PdfJsLike;

type TruthLine = TruthDoc["lines"][number];

export const normalizeText = (s: string) => s.toUpperCase().replace(/\s+/g, " ").trim();

export function lineMismatches(truth: TruthLine, got: BillLine): string[] {
  const out: string[] = [];
  if (truth.date !== got.date) out.push(`date ${truth.date} vs ${got.date}`);
  if ((truth.revenueCode ?? "") !== (got.revenueCode ?? "")) out.push(`rev ${truth.revenueCode} vs ${got.revenueCode}`);
  if ((truth.code ?? "") !== (got.code ?? "")) out.push(`code ${truth.code} vs ${got.code}`);
  if (truth.modifiers.join(",") !== got.modifiers.join(",")) out.push(`mods ${truth.modifiers} vs ${got.modifiers}`);
  if (truth.units !== got.units) out.push(`units ${truth.units} vs ${got.units}`);
  if (truth.amountCents !== got.amountCents) out.push(`amount ${truth.amountCents} vs ${got.amountCents}`);
  if (truth.kind !== got.kind) out.push(`kind ${truth.kind} vs ${got.kind}`);
  if (normalizeText(truth.description) !== normalizeText(got.description)) out.push(`desc "${truth.description}" vs "${got.description}"`);
  return out;
}

/** Pairs truth lines with read lines in order, allowing for missed or extra lines. */
export function alignLines(truth: TruthLine[], got: BillLine[]) {
  const n = truth.length;
  const m = got.length;
  const score = (i: number, j: number) => 8 - Math.min(8, lineMismatches(truth[i]!, got[j]!).length);
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      const s = score(i, j);
      dp[i]![j] = Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!, s >= 4 ? s + dp[i + 1]![j + 1]! : 0);
    }
  }
  const pairs: { truth?: TruthLine; got?: BillLine }[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    const s = score(i, j);
    if (s >= 4 && dp[i]![j] === s + dp[i + 1]![j + 1]!) {
      pairs.push({ truth: truth[i], got: got[j] });
      i += 1;
      j += 1;
    } else if (dp[i]![j] === dp[i + 1]![j]) {
      pairs.push({ truth: truth[i] });
      i += 1;
    } else {
      pairs.push({ got: got[j] });
      j += 1;
    }
  }
  while (i < n) pairs.push({ truth: truth[i++] });
  while (j < m) pairs.push({ got: got[j++] });
  return pairs;
}

export type DocScore = {
  id: string;
  layout: string;
  truthLines: number;
  readLines: number;
  exact: number;
  extra: number;
  missed: number;
  kindOk: boolean;
  headerChecks: Record<string, boolean>;
  problems: string[];
};

export function scoreDocument(truth: TruthDoc, doc: CaseDocument): DocScore {
  const pairs = alignLines(truth.lines, doc.lines);
  const problems: string[] = [];
  let exact = 0;
  let extra = 0;
  let missed = 0;
  for (const pair of pairs) {
    if (pair.truth && pair.got) {
      const diffs = lineMismatches(pair.truth, pair.got);
      if (diffs.length === 0) exact += 1;
      else problems.push(`line: ${diffs.join("; ")}`);
    } else if (pair.truth) {
      missed += 1;
      problems.push(`missed: ${pair.truth.date} ${pair.truth.code ?? pair.truth.revenueCode ?? ""} ${pair.truth.description} ${pair.truth.amountCents}`);
    } else if (pair.got) {
      extra += 1;
      problems.push(`extra: ${pair.got.date} ${pair.got.code ?? ""} "${pair.got.description}" ${pair.got.amountCents}`);
    }
  }
  const h = doc.header;
  const t = truth.header;
  const headerChecks: Record<string, boolean> = {
    statementDate: h.statementDate === t.statementDate,
    accountNumber: h.accountNumber === t.accountNumber,
    charges: h.totals.chargesCents === t.totals.chargesCents,
    amountDue: h.totals.amountDueCents === t.totals.amountDueCents,
    provider: (h.provider ?? "") === t.provider,
  };
  if (t.admissionDate) {
    headerChecks.admission = h.admissionDate === t.admissionDate;
    headerChecks.discharge = h.dischargeDate === t.dischargeDate;
  }
  for (const [key, ok] of Object.entries(headerChecks)) if (!ok) problems.push(`header ${key}: expected ${JSON.stringify((t as Record<string, unknown>)[key] ?? t.totals)} got ${JSON.stringify(key === "charges" ? h.totals.chargesCents : key === "amountDue" ? h.totals.amountDueCents : (h as Record<string, unknown>)[key])}`);
  const kindOk = doc.kind === truth.kind;
  if (!kindOk) problems.push(`kind ${truth.kind} vs ${doc.kind}`);
  return { id: truth.id, layout: truth.layout, truthLines: truth.lines.length, readLines: doc.lines.length, exact, extra, missed, kindOk, headerChecks, problems };
}

const standardFontDataUrl = path.join(process.cwd(), "node_modules", "pdfjs-dist", "standard_fonts") + path.sep;

export async function readPdfFile(file: string, name: string): Promise<CaseDocument> {
  const data = new Uint8Array(readFileSync(file));
  const text = await extractPdfText(pdfjs, data, { extraParams: { standardFontDataUrl } });
  return readPages(text.pages, { name, source: "pdf-text", pageCount: text.pageCount, now: new Date("2026-12-28T12:00:00Z") });
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const set = (arg("set") ?? "tune") as keyof typeof SETS;
  const dir = path.join("tests", "fixtures", "generated", set);
  const cfg = SETS[set];
  if (!existsSync(path.join(dir, "index.json"))) await generateSet(set, cfg.seed, cfg.count, dir);
  const index = JSON.parse(readFileSync(path.join(dir, "index.json"), "utf8")) as { ids: string[] };
  const scores: DocScore[] = [];
  for (const id of index.ids) {
    const truth = JSON.parse(readFileSync(path.join(dir, `${id}.json`), "utf8")) as TruthDoc;
    const doc = await readPdfFile(path.join(dir, `${id}.pdf`), id);
    scores.push(scoreDocument(truth, doc));
  }
  const totalTruth = scores.reduce((s, d) => s + d.truthLines, 0);
  const totalRead = scores.reduce((s, d) => s + d.readLines, 0);
  const totalExact = scores.reduce((s, d) => s + d.exact, 0);
  const recall = totalTruth ? totalExact / totalTruth : 1;
  const precision = totalRead ? totalExact / totalRead : 1;
  const headerKeys = [...new Set(scores.flatMap((s) => Object.keys(s.headerChecks)))];
  const headerRates = Object.fromEntries(
    headerKeys.map((k) => {
      const relevant = scores.filter((s) => k in s.headerChecks);
      return [k, relevant.filter((s) => s.headerChecks[k]).length / relevant.length];
    }),
  );
  const byLayout: Record<string, { truth: number; exact: number; read: number }> = {};
  for (const s of scores) {
    const entry = (byLayout[s.layout] ??= { truth: 0, exact: 0, read: 0 });
    entry.truth += s.truthLines;
    entry.exact += s.exact;
    entry.read += s.readLines;
  }
  const report = {
    eval: "reader-text-pdf",
    set,
    documents: scores.length,
    lines: totalTruth,
    exactLineRecall: Number(recall.toFixed(4)),
    exactLinePrecision: Number(precision.toFixed(4)),
    kindAccuracy: scores.filter((s) => s.kindOk).length / scores.length,
    headerAccuracy: headerRates,
    byLayout: Object.fromEntries(Object.entries(byLayout).map(([k, v]) => [k, { lines: v.truth, recall: Number((v.exact / Math.max(1, v.truth)).toFixed(4)), precision: Number((v.exact / Math.max(1, v.read)).toFixed(4)) }])),
    target: { exactLineRecall: 0.97, exactLinePrecision: 0.97 },
    pass: recall >= 0.97 && precision >= 0.97,
    worst: scores.filter((s) => s.problems.length).sort((a, b) => b.problems.length - a.problems.length).slice(0, 12).map((s) => ({ id: s.id, layout: s.layout, problems: s.problems.slice(0, 8) })),
  };
  mkdirSync(path.join("evals", "reports"), { recursive: true });
  writeFileSync(path.join("evals", "reports", `reader-text-${set}.json`), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ ...report, worst: undefined }, null, 2));
  if (process.argv.includes("--show")) for (const w of report.worst) console.log(w.id, w.layout, "\n  " + w.problems.join("\n  "));
  if (!report.pass) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  await main();
}
