import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { readPages } from "@/lib/reader";
import { extractPdfText, type PdfJsLike } from "@/lib/reader/pdf";
import { networkFrom } from "@/lib/reader/eob";
import { eobLineMismatches } from "../../evals/reader-eob";
import { lineMismatches } from "../../evals/reader-text";
import { buildEob, pickEobStyle, renderEob } from "../synth/eob";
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

describe("reading synthetic EOBs end to end", () => {
  // A quick slice of the EOB eval (npm run eval:eob), covering each column layout.
  const seeds = Array.from({ length: 9 }, (_, i) => 60_001 + i * 11);
  it.each(seeds)("reads every service and claim fact of synthetic EOB %i", async (seed) => {
    const scenario = buildScenario(seed, { encounter: ENCOUNTERS[seed % ENCOUNTERS.length] });
    const rng = new Rng(seed * 19 + 1);
    const style = { ...pickEobStyle(rng), variant: (seed % 3) as 0 | 1 | 2 };
    const truth = buildEob(scenario, rng, style);
    const text = await extractPdfText(pdfjs, await renderEob(truth, scenario), { extraParams: { standardFontDataUrl } });
    const doc = readPages(text.pages, { name: `eob-${seed}.pdf`, source: "pdf-text", now: new Date("2026-12-28T00:00:00Z") });

    expect(doc.kind).toBe("eob");
    expect(doc.lines).toEqual([]);
    const eob = doc.eob!;
    expect(eob.lines).toHaveLength(truth.lines.length);
    truth.lines.forEach((line, i) => {
      expect(eobLineMismatches(line, eob.lines[i]!, truth.columns, style.upperCase), `service ${i + 1} (layout ${style.variant})`).toEqual([]);
    });
    expect(eob).toMatchObject({
      claimNumber: truth.claimNumber,
      providerName: truth.providerName,
      statementDate: truth.statementDate,
      networkStatus: truth.networkStatus,
      insurerName: truth.insurerName,
      denied: truth.denied,
    });
    expect(eob.totals.patientResponsibilityCents).toBe(truth.totals.patientResponsibilityCents);
  });
});

describe("EOB facts", () => {
  it("reads network status from labels and sentences", () => {
    expect(networkFrom("In-network")).toBe("in");
    expect(networkFrom("Out of network")).toBe("out");
    expect(networkFrom("Non-participating provider")).toBe("out");
    expect(networkFrom("See back")).toBe("unknown");
  });
});
