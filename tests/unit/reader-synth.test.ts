import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { readPages } from "@/lib/reader";
import { extractPdfText, type PdfJsLike } from "@/lib/reader/pdf";
import { lineMismatches } from "../../evals/reader-text";
import { Rng } from "../synth/random";
import { pickStyle, renderBill } from "../synth/render";
import { buildScenario, type EncounterType } from "../synth/scenario";

const pdfjs = { getDocument } as unknown as PdfJsLike;
const standardFontDataUrl = path.join(process.cwd(), "node_modules", "pdfjs-dist", "standard_fonts") + path.sep;

const ENCOUNTERS: EncounterType[] = ["er_visit", "outpatient_surgery", "inpatient_stay", "imaging", "lab_only", "physician", "ambulance"];

describe("reading synthetic PDF bills end to end", () => {
  // A quick, deterministic slice of the full eval (npm run eval:reader) so `npm test` catches regressions.
  const seeds = Array.from({ length: 15 }, (_, i) => 50_001 + i * 7);
  it.each(seeds)("reads every line of synthetic bill %i exactly", async (seed) => {
    const scenario = buildScenario(seed, { encounter: ENCOUNTERS[seed % ENCOUNTERS.length] });
    const style = pickStyle(new Rng(seed * 31 + 7), scenario);
    const { bytes, truth } = await renderBill(scenario, style);
    const text = await extractPdfText(pdfjs, bytes, { extraParams: { standardFontDataUrl } });
    const doc = readPages(text.pages, { name: `synth-${seed}.pdf`, source: "pdf-text", pageCount: text.pageCount, now: new Date("2026-12-28T00:00:00Z") });

    expect(doc.kind).toBe(truth.kind);
    expect(doc.lines).toHaveLength(truth.lines.length);
    truth.lines.forEach((line, i) => {
      expect(lineMismatches(line, doc.lines[i]!), `line ${i + 1} (${style.layout})`).toEqual([]);
    });
    expect(doc.header.statementDate).toBe(truth.header.statementDate);
    expect(doc.header.accountNumber).toBe(truth.header.accountNumber);
    expect(doc.header.totals.amountDueCents).toBe(truth.header.totals.amountDueCents);
  });
});
