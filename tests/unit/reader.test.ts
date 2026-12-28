import { describe, expect, it } from "vitest";
import { readPages } from "@/lib/reader";
import { assignToSpans, detectHeader, headerField, inferSpans, segmentHeaderCell } from "@/lib/reader/columns";
import { extractHeader, isSummaryLabel } from "@/lib/reader/header";
import { detectKind } from "@/lib/reader/kind";
import { buildRows } from "@/lib/reader/layout";
import { parseLines } from "@/lib/reader/lines";
import { classify, isModifierList, normalizeRevenueCode, parseCode, parseQuantity, strongMoney } from "@/lib/reader/tokens";
import type { Cell, PageText, TextItem } from "@/lib/reader/types";

/** Builds a page from rows of [text, x] pairs, 12 points apart, font size 8. */
function page(rows: [string, number][][], pageNumber = 1): PageText {
  const items: TextItem[] = [];
  rows.forEach((row, i) => {
    for (const [text, x] of row) items.push({ text, x, y: 40 + i * 12, width: text.length * 4.4, height: 8 });
  });
  return { page: pageNumber, width: 612, height: 792, items };
}

const cell = (text: string, x0: number, x1 = x0 + text.length * 4.4): Cell => ({ text, x0, x1, top: 0, bottom: 8, height: 8, confidence: 1 });

describe("tokens", () => {
  it("reads codes with modifiers", () => {
    expect(parseCode("99284")).toEqual({ code: "99284", codeType: "cpt", modifiers: [] });
    expect(parseCode("99284-25")).toEqual({ code: "99284", codeType: "cpt", modifiers: ["25"] });
    expect(parseCode("j1885 jz")).toEqual({ code: "J1885", codeType: "hcpcs", modifiers: ["JZ"] });
    expect(parseCode("0001F")).toMatchObject({ code: "0001F", codeType: "cpt" });
    expect(parseCode("00409-4888-20")).toMatchObject({ codeType: "ndc" });
    expect(parseCode("99284 XX")).toBeNull();
    expect(parseCode("W1234")).toBeNull();
    expect(parseCode("hello")).toBeNull();
  });

  it("normalizes revenue codes", () => {
    expect(normalizeRevenueCode("450")).toBe("0450");
    expect(normalizeRevenueCode("0300")).toBe("0300");
    expect(normalizeRevenueCode("0050")).toBeNull();
    expect(normalizeRevenueCode("12345")).toBeNull();
  });

  it("tells modifiers, quantities and money apart", () => {
    expect(isModifierList("LT RT")).toEqual(["LT", "RT"]);
    expect(isModifierList("AB")).toBeNull();
    expect(parseQuantity("3")).toBe(3);
    expect(parseQuantity("1.5")).toBe(1.5);
    expect(parseQuantity("0")).toBeNull();
    expect(parseQuantity("Qty 2")).toBe(2);
    expect(strongMoney("12.00")).toBe(1200);
    expect(strongMoney("12")).toBeNull();
    expect(strongMoney("(5.00)")).toBe(-500);
  });

  it("classifies cells", () => {
    expect(classify("03/14/2026").kind).toBe("date");
    expect(classify("$1,234.56").kind).toBe("money");
    expect(classify("85025").kind).toBe("code");
    expect(classify("0450").kind).toBe("revenue");
    expect(classify("2").kind).toBe("number");
    expect(classify("LT").kind).toBe("modifiers");
    expect(classify("CBC W AUTO DIFF").kind).toBe("text");
  });
});

describe("layout", () => {
  it("groups items into rows and joins close words into cells", () => {
    const rows = buildRows(page([[["03/14/2026", 40], ["CBC", 150], ["W", 166], ["DIFF", 174], ["186.00", 500]]]));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.cells.map((c) => c.text)).toEqual(["03/14/2026", "CBC W DIFF", "186.00"]);
  });

  it("splits fixed-width runs on double spaces", () => {
    const rows = buildRows({
      page: 1,
      width: 612,
      height: 792,
      items: [{ text: "03/14/26  85025  CBC W DIFF      1   186.00", x: 40, y: 40, width: 44 * 4.8, height: 8 }],
    });
    expect(rows[0]!.cells.map((c) => c.text)).toEqual(["03/14/26", "85025", "CBC W DIFF", "1", "186.00"]);
  });

  it("returns nothing for an empty page", () => {
    expect(buildRows({ page: 1, width: 1, height: 1, items: [] })).toEqual([]);
  });
});

describe("columns", () => {
  it("recognizes header labels", () => {
    expect(headerField("Service Date")).toBe("date");
    expect(headerField("Rev Code")).toBe("revenueCode");
    expect(headerField("CPT/HCPCS")).toBe("code");
    expect(headerField("Charge Code")).toBe("internalCode");
    expect(headerField("Description of Service")).toBe("description");
    expect(headerField("Qty")).toBe("units");
    expect(headerField("Charges")).toBe("amount");
    expect(headerField("Patient Balance")).toBe("patientBalance");
    expect(headerField("Plan Paid")).toBe("insurancePaid");
    expect(headerField("Allowed Amount")).toBe("allowed");
    expect(headerField("Hello there")).toBeNull();
  });

  it("splits header labels that a PDF joined together", () => {
    expect(segmentHeaderCell(cell("CPT/HCPCS Description", 146, 263)).map((c) => c.text)).toEqual(["CPT/HCPCS", "Description"]);
    expect(segmentHeaderCell(cell("Service DateRev CodeHCPCS", 40, 176)).map((c) => c.text)).toEqual(["Service Date", "Rev Code", "HCPCS"]);
    expect(segmentHeaderCell(cell("Charges", 10)).map((c) => c.text)).toEqual(["Charges"]);
  });

  it("detects a header row and finds the data columns from the gaps", () => {
    const rows = buildRows(
      page([
        [["Date", 40], ["Code", 110], ["Description", 170], ["Qty", 400], ["Charges", 480]],
        [["03/14/2026", 40], ["85025", 110], ["CBC W AUTO DIFF", 170], ["1", 410], ["186.00", 490]],
        [["03/14/2026", 40], ["80053", 110], ["COMPREHENSIVE METABOLIC PNL", 170], ["1", 410], ["412.00", 490]],
      ]),
    );
    const layout = detectHeader(rows[0]!);
    expect(layout?.columns.map((c) => c.field)).toEqual(["date", "code", "description", "units", "amount"]);
    const spans = inferSpans(layout!, rows.slice(1))!;
    expect(spans.map((s) => s.field)).toEqual(["date", "code", "description", "units", "amount"]);
    const assigned = assignToSpans(rows[2]!.cells, spans);
    expect([...assigned.values()].map((v) => v.text)).toEqual(["03/14/2026", "80053", "COMPREHENSIVE METABOLIC PNL", "1", "412.00"]);
  });

  it("splits a run that crosses two columns where both halves make sense", () => {
    const spans = [
      { x0: 40, x1: 88, field: "date" as const },
      { x0: 89, x1: 143, field: "code" as const },
    ];
    const assigned = assignToSpans([cell("Jul 20, 2026 76700", 40, 143)], spans);
    expect(assigned.get(0)?.text).toBe("Jul 20, 2026");
    expect(assigned.get(1)?.text).toBe("76700");
  });

  it("does not take a row of numbers for a header", () => {
    expect(detectHeader(buildRows(page([[["Charges", 40], ["12.00", 100], ["Qty", 200]]]))[0]!)).toBeNull();
  });
});

describe("lines", () => {
  it("parses a simple itemized table, including wrapped descriptions and same-day dates", () => {
    const rows = buildRows(
      page([
        [["Date", 40], ["Rev", 100], ["Code", 140], ["Description", 200], ["Qty", 400], ["Charges", 480]],
        [["03/14/2026", 40], ["0450", 100], ["99284", 140], ["ER VISIT LEVEL 4", 200], ["1", 410], ["1,840.00", 480]],
        [["0300", 100], ["85025", 140], ["CBC WITH", 200], ["2", 410], ["372.00", 490]],
        [["DIFFERENTIAL", 200]],
        [["03/15/2026", 40], ["0250", 100], ["IBUPROFEN 600MG TAB", 200], ["1", 410], ["(12.00)", 486]],
        [["Total Charges", 200], ["2,200.00", 480]],
      ]),
    );
    const { lines } = parseLines(rows, { referenceYear: 2026 });
    expect(lines).toHaveLength(3);
    expect(lines[0]).toMatchObject({ date: "2026-03-14", revenueCode: "0450", code: "99284", units: 1, amountCents: 184000, kind: "charge" });
    expect(lines[1]).toMatchObject({ date: "2026-03-14", code: "85025", description: "CBC WITH DIFFERENTIAL", units: 2, amountCents: 37200 });
    expect(lines[1]!.fieldConfidence.date).toBeLessThan(1);
    expect(lines[2]).toMatchObject({ date: "2026-03-15", revenueCode: "0250", code: undefined, amountCents: -1200 });
  });

  it("marks payments and adjustments as credits", () => {
    const rows = buildRows(
      page([
        [["Date", 40], ["Description", 120], ["Amount", 480]],
        [["04/02/2026", 40], ["INSURANCE PAYMENT - SAMPLE PLAN", 120], ["500.00-", 480]],
        [["04/02/2026", 40], ["CONTRACTUAL ADJUSTMENT", 120], ["200.00", 480]],
      ]),
    );
    const { lines } = parseLines(rows, {});
    expect(lines.map((l) => [l.kind, l.amountCents])).toEqual([
      ["payment", -50000],
      ["adjustment", -20000],
    ]);
  });

  it("reads rows by shape when there is no header, but only with a date or code", () => {
    const rows = buildRows(
      page([
        [["03/14/2026", 40], ["99213", 110], ["OFFICE VISIT", 170], ["2", 400], ["150.00", 460], ["300.00", 530]],
        [["Some note", 40], ["12.00", 500]],
      ]),
    );
    const { lines } = parseLines(rows, {});
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ date: "2026-03-14", code: "99213", units: 2, amountCents: 30000, description: "OFFICE VISIT" });
  });
});

describe("header facts and document kind", () => {
  it("finds labeled facts beside or below their labels", () => {
    const rows = buildRows(
      page([
        [["Sample General Hospital", 40]],
        [["Statement Date:", 330], ["04/12/2026", 440]],
        [["Account Number", 330]],
        [["HB12345678", 330]],
        [["Admission Date: 03/14/2026", 330]],
        [["Discharge Date: 03/17/2026", 330]],
        [["Primary Insurance: Sample Health Plan", 330]],
        [["Total Charges", 330], ["9,875.00", 500]],
        [["Insurance Payments", 330], ["(4,000.00)", 496]],
        [["Amount Due", 330], ["5,875.00", 500]],
      ]),
    );
    const facts = extractHeader(rows, new Set());
    expect(facts).toMatchObject({
      statementDate: "2026-04-12",
      accountNumber: "HB12345678",
      admissionDate: "2026-03-14",
      dischargeDate: "2026-03-17",
      insurerName: "Sample Health Plan",
      mentionsInsurance: true,
      provider: "Sample General Hospital",
    });
    expect(facts.totals).toEqual({ chargesCents: 987500, insurancePaymentsCents: -400000, amountDueCents: 587500 });
  });

  it("reads a service date range", () => {
    const facts = extractHeader(buildRows(page([[["Dates of Service:", 40], ["03/14/2026 - 03/16/2026", 200]]])), new Set());
    expect(facts.serviceFromDate).toBe("2026-03-14");
    expect(facts.serviceToDate).toBe("2026-03-16");
  });

  it("recognizes summary-box labels", () => {
    expect(isSummaryLabel("Payments from Insurance")).toBe(true);
    expect(isSummaryLabel("Amount Due")).toBe(true);
    expect(isSummaryLabel("CBC W DIFF")).toBe(false);
  });

  it("tells document kinds apart", () => {
    const rowsWith = (text: string) => buildRows(page([[[text, 40]]]));
    expect(detectKind(rowsWith("EXPLANATION OF BENEFITS - This is not a bill"), 0, 0)).toBe("eob");
    expect(detectKind(rowsWith("Good Faith Estimate for your scheduled care"), 0, 0)).toBe("good_faith_estimate");
    expect(detectKind(rowsWith("This is an attempt to collect a debt"), 0, 0)).toBe("collection_letter");
    expect(detectKind(rowsWith("Amount Due"), 0, 0)).toBe("summary_bill");
    expect(detectKind(rowsWith("Charges"), 1, 1, true)).toBe("itemized_bill");
    expect(detectKind(rowsWith("hello"), 0, 0)).toBe("other");
  });
});

describe("readPages", () => {
  it("turns pages into a structured document with ids and notes", () => {
    const doc = readPages(
      [
        page([
          [["Sample Hospital", 40]],
          [["Statement Date: 04/12/2026", 330]],
          [["Amount Due", 330], ["120.00", 500]],
        ]),
      ],
      { name: "bill.pdf", source: "pdf-text", now: new Date("2026-12-28T00:00:00Z") },
    );
    expect(doc.kind).toBe("summary_bill");
    expect(doc.lines).toEqual([]);
    expect(doc.notes.join(" ")).toMatch(/itemized bill/);
    expect(doc.header.totals.amountDueCents).toBe(12000);
  });
});
