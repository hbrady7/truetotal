import { describe, expect, it } from "vitest";
import { checkerReducer, initialState, manualDocument, uncertainFields, type CheckerState } from "@/lib/checker/state";
import { checkTotals } from "@/lib/checks/totals";
import type { CaseDocument } from "@/lib/model";
import { readPages, rowsFromPages } from "@/lib/reader";
import { assignToColumns, assignToSpans, detectHeader, inferSpans, isNumericField } from "@/lib/reader/columns";
import { buildRows } from "@/lib/reader/layout";
import { parseLines } from "@/lib/reader/lines";
import { textToPages } from "@/lib/reader/text";
import type { Cell, PageText, TextItem } from "@/lib/reader/types";

function page(rows: [string, number][][]): PageText {
  const items: TextItem[] = [];
  rows.forEach((row, i) => {
    for (const [text, x] of row) items.push({ text, x, y: 40 + i * 12, width: text.length * 4.4, height: 8 });
  });
  return { page: 1, width: 612, height: 792, items };
}

const cell = (text: string, x0: number, x1 = x0 + text.length * 4.4): Cell => ({ text, x0, x1, top: 0, bottom: 8, height: 8, confidence: 1 });

describe("pasted text", () => {
  it("lays out tab-separated text by column", () => {
    const pages = textToPages(["Date\tCode\tDescription\tCharges", "03/14/2026\t85025\tCBC\t186.00", "03/14/2026\t\tSUPPLY KIT\t12.00"].join("\n"));
    const rows = rowsFromPages(pages);
    expect(rows[1]!.cells.map((c) => c.x0)).toEqual([0, 180, 360, 540]);
    // An empty field keeps later fields in their own columns.
    expect(rows[2]!.cells.map((c) => c.x0)).toEqual([0, 360, 540]);
    const doc = readPages(pages, { name: "paste", source: "paste", referenceYear: 2026 });
    expect(doc.lines.map((l) => [l.code, l.description, l.amountCents])).toEqual([
      ["85025", "CBC", 18600],
      [undefined, "SUPPLY KIT", 1200],
    ]);
  });

  it("reads space-aligned text by character position", () => {
    const pages = textToPages(["Date        Code    Description        Qty   Charges", "03/14/2026  85025   CBC WITH DIFF        1    186.00"].join("\n"));
    const doc = readPages(pages, { name: "paste", source: "paste" });
    expect(doc.lines[0]).toMatchObject({ code: "85025", description: "CBC WITH DIFF", units: 1, amountCents: 18600 });
  });

  it("expands a lone tab into a column gap", () => {
    const rows = rowsFromPages(textToPages("Statement Date:\t04/12/2026"));
    expect(rows[0]!.cells.map((c) => c.text)).toEqual(["Statement Date:", "04/12/2026"]);
  });
});

describe("column edge cases", () => {
  const header = () =>
    detectHeader(
      buildRows(page([[["Service Date", 40], ["Rev", 110], ["CPT", 150], ["Mod", 190], ["Description", 230], ["Units", 400], ["Unit Price", 440], ["Charges", 520]]]))[0]!,
    )!;

  it("knows which fields are numeric", () => {
    expect(isNumericField("amount")).toBe(true);
    expect(isNumericField("units")).toBe(true);
    expect(isNumericField("description")).toBe(false);
  });

  it("returns no spans without data rows", () => {
    expect(inferSpans(header(), [])).toBeNull();
  });

  it("falls back to header regions when needed", () => {
    const assigned = assignToColumns([cell("03/14/2026", 40), cell("85025", 150), cell("186.00", 520)], header());
    expect([...assigned.values()].map((v) => v.text)).toEqual(["03/14/2026", "85025", "186.00"]);
  });

  it("assigns a cell that misses every span to the nearest one", () => {
    const spans = [
      { x0: 0, x1: 50, field: "date" as const },
      { x0: 100, x1: 150, field: "amount" as const },
    ];
    const assigned = assignToSpans([cell("12.00", 160, 180)], spans);
    expect(assigned.get(1)?.text).toBe("12.00");
  });

  it("reads modifier, unit price and revenue code columns", () => {
    const rows = buildRows(
      page([
        [["Service Date", 40], ["Rev", 110], ["CPT", 150], ["Mod", 190], ["Description", 230], ["Units", 400], ["Unit Price", 440], ["Charges", 520]],
        [["03/14/2026", 40], ["0450", 110], ["99284", 150], ["25", 190], ["ER VISIT", 230], ["1", 410], ["1,840.00", 440], ["1,840.00", 520]],
        [["03/14/2026", 40], ["0636", 110], ["J2405", 150], ["JZ", 190], ["ONDANSETRON", 230], ["4", 410], ["11.25", 448], ["", 520]],
      ]),
    );
    const { lines } = parseLines(rows, {});
    expect(lines[0]).toMatchObject({ revenueCode: "0450", code: "99284", modifiers: ["25"], units: 1, amountCents: 184000 });
    // No amount printed: quantity × unit price, marked less certain.
    expect(lines[1]).toMatchObject({ code: "J2405", modifiers: ["JZ"], units: 4, amountCents: 4500 });
    expect(lines[1]!.fieldConfidence.amount).toBeLessThan(1);
  });

  it("reads per-line insurance, adjustment and balance columns", () => {
    const rows = buildRows(
      page([
        [["DOS", 40], ["CPT", 100], ["Description", 150], ["Charges", 330], ["Ins Paid", 390], ["Adj", 450], ["Balance", 510]],
        [["03/14/26", 40], ["99214", 100], ["OFFICE VISIT", 150], ["250.00", 330], ["(120.00)", 386], ["(80.00)", 450], ["50.00", 514]],
      ]),
    );
    const { lines } = parseLines(rows, {});
    expect(lines[0]).toMatchObject({ amountCents: 25000, insurancePaidCents: -12000, adjustmentCents: -8000, patientBalanceCents: 5000 });
  });

  it("uses the posting date only when there is no service date", () => {
    const rows = buildRows(
      page([
        [["Post Date", 40], ["Code", 110], ["Description", 170], ["Amount", 480]],
        [["04/01/2026", 40], ["85025", 110], ["CBC", 170], ["186.00", 480]],
      ]),
    );
    expect(parseLines(rows, {}).lines[0]!.date).toBe("2026-04-01");
  });

  it("reads a revenue code printed in the code column", () => {
    const rows = buildRows(
      page([
        [["Date", 40], ["Code", 110], ["Description", 170], ["Amount", 480]],
        [["04/01/2026", 40], ["0250", 110], ["PHARMACY", 170], ["86.00", 480]],
        [["04/01/2026", 40], ["0300 85025", 110], ["CBC", 170], ["186.00", 480]],
      ]),
    );
    const { lines } = parseLines(rows, {});
    expect(lines[0]).toMatchObject({ revenueCode: "0250", code: undefined, codeType: "revenue" });
    expect(lines[1]).toMatchObject({ revenueCode: "0300", code: "85025" });
  });

  it("skips page furniture and does not join text across a big gap", () => {
    const rows = buildRows(
      page([
        [["Date", 40], ["Code", 110], ["Description", 170], ["Amount", 480]],
        [["04/01/2026", 40], ["85025", 110], ["CBC", 170], ["186.00", 480]],
        [["Page 1 of 2", 40]],
        [["Continued", 170]],
      ]),
    );
    const { lines } = parseLines(rows, {});
    expect(lines).toHaveLength(1);
    expect(lines[0]!.description).toBe("CBC");
  });
});

function doc(overrides: Partial<CaseDocument> = {}): CaseDocument {
  return { ...manualDocument("Test"), lines: [], ...overrides };
}

const line = (amountCents: number, kind: "charge" | "payment" | "adjustment" = "charge") => ({
  id: `l${amountCents}${kind}`,
  docId: "d",
  modifiers: [],
  description: "",
  units: 1,
  amountCents,
  kind,
  confidence: 1,
  fieldConfidence: {},
  flags: {},
});

describe("totals check", () => {
  it("passes when lines and totals agree", () => {
    const result = checkTotals(doc({ lines: [line(10000), line(5000)], header: { totals: { chargesCents: 15000, insurancePaymentsCents: -6000, amountDueCents: 9000 } } }));
    expect(result).toMatchObject({ chargesMatch: true, dueMatch: true, expectedDueCents: 9000 });
  });

  it("reports the difference when lines don't add up", () => {
    const result = checkTotals(doc({ lines: [line(10000)], header: { totals: { chargesCents: 12000 } } }));
    expect(result).toMatchObject({ chargesMatch: false, chargesDifferenceCents: -2000 });
    expect(result.dueMatch).toBeUndefined();
  });

  it("uses payment lines when the totals box lists no credits", () => {
    const result = checkTotals(doc({ lines: [line(10000), line(-4000, "payment")], header: { totals: { amountDueCents: 6000 } } }));
    expect(result).toMatchObject({ dueMatch: true, lineCreditsCents: -4000, expectedDueCents: 6000 });
  });

  it("treats credits typed as positive numbers as credits", () => {
    const result = checkTotals(doc({ lines: [], header: { totals: { chargesCents: 10000, adjustmentsCents: 2500, amountDueCents: 7500 } } }));
    expect(result.dueMatch).toBe(true);
  });

  it("ignores rounding of a few cents", () => {
    const result = checkTotals(doc({ lines: [line(10003)], header: { totals: { chargesCents: 10000 } } }));
    expect(result.chargesMatch).toBe(true);
  });
});

describe("checker state", () => {
  it("adds, edits, deletes and restores lines", () => {
    let state: CheckerState = checkerReducer(initialState, { type: "addDocument", document: manualDocument() });
    const docId = state.documents[0]!.id;
    const lineId = state.documents[0]!.lines[0]!.id;
    state = checkerReducer(state, { type: "updateLine", docId, lineId, patch: { amountCents: 500, code: "85025" } });
    const edited = state.documents[0]!.lines[0]!;
    expect(edited).toMatchObject({ amountCents: 500, code: "85025", flags: { added: true, edited: true } });
    expect(edited.fieldConfidence).toMatchObject({ amount: 1, code: 1 });

    state = checkerReducer(state, { type: "addLine", docId, lineId: "line_two" });
    expect(state.documents[0]!.lines).toHaveLength(2);
    state = checkerReducer(state, { type: "deleteLine", docId, lineId });
    expect(state.documents[0]!.lines.map((l) => l.id)).toEqual(["line_two"]);
    expect(state.undo?.index).toBe(0);
    state = checkerReducer(state, { type: "undoDelete" });
    expect(state.documents[0]!.lines.map((l) => l.id)).toEqual([lineId, "line_two"]);
    expect(checkerReducer(state, { type: "undoDelete" })).toBe(state);
    expect(checkerReducer(state, { type: "deleteLine", docId, lineId: "missing" })).toBe(state);
  });

  it("updates kind, header facts and totals, moves between steps and resets", () => {
    let state = checkerReducer(initialState, { type: "addDocument", document: manualDocument() });
    const docId = state.documents[0]!.id;
    state = checkerReducer(state, { type: "setKind", docId, kind: "eob" });
    state = checkerReducer(state, { type: "updateHeader", docId, patch: { provider: "Sample Hospital" } });
    state = checkerReducer(state, { type: "updateTotals", docId, patch: { amountDueCents: 1000 } });
    state = checkerReducer(state, { type: "goTo", step: "review" });
    expect(state.documents[0]).toMatchObject({ kind: "eob", header: { provider: "Sample Hospital", totals: { amountDueCents: 1000 } } });
    expect(state.step).toBe("review");
    state = checkerReducer(state, { type: "removeDocument", docId });
    expect(state.documents).toEqual([]);
    expect(checkerReducer(state, { type: "reset" })).toEqual(initialState);
  });

  it("lists fields the reader was unsure about", () => {
    expect(uncertainFields({ ...line(1), fieldConfidence: { date: 0.5, amount: 1, code: 0.79 } })).toEqual(["date", "code"]);
  });

  it("marking a line not recognized doesn't count as an edit", () => {
    let state = checkerReducer(initialState, { type: "addDocument", document: manualDocument() });
    const docId = state.documents[0]!.id;
    const lineId = state.documents[0]!.lines[0]!.id;
    state = checkerReducer(state, { type: "updateLine", docId, lineId, patch: { flags: { notRecognized: true } } });
    expect(state.documents[0]!.lines[0]!.flags).toEqual({ added: true, notRecognized: true });
  });
});

describe("more column and header cases", () => {
  it("names a data column with no header above it after the nearest header edge", () => {
    const rows = buildRows(
      page([
        [["Date", 40], ["Description", 140], ["Charges", 500]],
        [["04/01/2026", 40], ["85025", 96], ["CBC", 140], ["186.00", 506]],
        [["04/01/2026", 40], ["80053", 96], ["CMP", 140], ["412.00", 506]],
      ]),
    );
    const layout = detectHeader(rows[0]!)!;
    const spans = inferSpans(layout, rows.slice(1))!;
    // The code column has no header; it sits closest to "Date" by left edge, but too far to be called that.
    expect(spans.map((s) => s.field)).toEqual(["date", "remarks", "description", "amount"]);
  });

  it("keeps one span per field when two data columns sit under one header", () => {
    const rows = buildRows(
      page([
        [["Date", 40], ["Description", 120], ["Charges", 420]],
        [["04/01/2026", 40], ["CBC", 120], ["1", 380], ["186.00", 426]],
        [["04/01/2026", 40], ["CMP", 120], ["2", 380], ["824.00", 426]],
      ]),
    );
    const layout = detectHeader(rows[0]!)!;
    const fields = inferSpans(layout, rows.slice(1))!.map((s) => s.field);
    expect(fields.filter((f) => f === "amount")).toHaveLength(1);
  });

  it("splits merged runs by the kind of value each column holds", () => {
    const pairs: [string, string, string, string][] = [
      ["revenueCode", "code", "0450 99284", "99284"],
      ["code", "modifiers", "99284 25", "25"],
      ["description", "units", "CBC 2", "2"],
      ["units", "amount", "2 186.00", "186.00"],
    ];
    for (const [a, b, text, right] of pairs) {
      const spans = [
        { x0: 0, x1: 40, field: a as never },
        { x0: 41, x1: 120, field: b as never },
      ];
      const assigned = assignToSpans([cell(text, 0, 120)], spans);
      expect(assigned.get(1)?.text, `${a}|${b}`).toBe(right);
    }
  });

  it("reads labels with values on the next line and ignores a second amount due", () => {
    const rows = buildRows(
      page([
        [["Statement Date", 40], ["Due Date", 200]],
        [["04/12/2026", 40], ["05/12/2026", 200]],
        [["Amount Due", 330], ["120.00", 500]],
        [["Account Number: none", 40]],
        [["Insurance: 12.00", 40]],
        [["Amount Due", 330], ["999.00", 500]],
      ]),
    );
    const facts = readPages([page([])], { name: "x", source: "pdf-text" }).header;
    expect(facts.totals).toEqual({});
    const result = readPages(
      [
        {
          page: 1,
          width: 612,
          height: 792,
          items: rows.flatMap((r) => r.cells.map((c) => ({ text: c.text, x: c.x0, y: r.top, width: c.x1 - c.x0, height: 8 }))),
        },
      ],
      { name: "x", source: "pdf-text" },
    ).header;
    expect(result.statementDate).toBe("2026-04-12");
    expect(result.dueDate).toBe("2026-05-12");
    expect(result.totals.amountDueCents).toBe(12000);
    expect(result.accountNumber).toBeUndefined();
    expect(result.insurerName).toBeUndefined();
  });

  it("joins touching text runs without adding a space, and drops empty runs", () => {
    const rows = buildRows({
      page: 1,
      width: 612,
      height: 792,
      items: [
        { text: "CB", x: 40, y: 40, width: 8.8, height: 8 },
        { text: "C", x: 48.8, y: 40, width: 4.4, height: 8 },
        { text: "   ", x: 60, y: 40, width: 10, height: 8 },
        { text: "x", x: 70, y: 40, width: 4, height: 0 },
      ],
    });
    expect(rows[0]!.cells.map((c) => c.text)).toEqual(["CBC"]);
  });
});
