/**
 * Turns table rows into bill lines. Uses the column header when there is one,
 * and falls back to recognizing values by their shape when there isn't.
 */
import { parseDate } from "@/lib/dates";
import type { BillLine, CodeType, LineField, LineKind } from "@/lib/model";
import { assignToColumns, assignToSpans, cellsToWords, detectHeader, inferSpans, type ColumnField, type ColumnLayout, type DataSpan } from "./columns";
import { isSummaryLabel } from "./header";
import { classify, isModifierList, normalizeRevenueCode, parseCode, parseQuantity, strongMoney } from "./tokens";
import type { Row } from "./types";

export type ParsedLine = Omit<BillLine, "id" | "docId"> & {
  rowIndex: number;
  /** Where the description starts, to recognize wrapped continuation rows. */
  descriptionX0?: number;
};

const PAYMENT_RE = /\b(payments?|pmts?\.?|paid|remittance|refund|copay\s*(received|collected))\b/i;
const ADJUSTMENT_RE = /\b(adj(ustments?|\.)?|discounts?|write[\s-]?offs?|contractual|allowance|courtesy|charity\s*care|financial\s*assistance)\b/i;
const NOISE_RE = /^(page\s*\d+(\s*(of|\/)\s*\d+)?|continued( on next page)?|\(?continued\)?|.*\bpage\s*\d+\s*of\s*\d+.*)$/i;
// A department heading: a revenue code and an all-caps name, nothing else (no amounts, no other numbers).
const SECTION_RE = /^(0?\d{3})\s+([A-Z][A-Z&/\-,' ]{2,60})$/;
const TOTAL_RE = /\b(sub-?total|totals?|balance\s*(due|forward)?|amount\s*due|please\s*pay|grand\s*total|page\s*total|you\s*owe|statement\s*total)\b/i;

export type LineParseOptions = { referenceYear?: number };

function kindFor(description: string, amountCents: number): LineKind {
  if (PAYMENT_RE.test(description)) return "payment";
  if (ADJUSTMENT_RE.test(description)) return "adjustment";
  if (amountCents < 0 && /\b(credit|reversal|refund)\b/i.test(description)) return "adjustment";
  return "charge";
}

function codeFrom(text: string): { code?: string; codeType?: CodeType; modifiers: string[]; revenueCode?: string } | null {
  const direct = parseCode(text);
  if (direct) return { code: direct.code, codeType: direct.codeType, modifiers: direct.modifiers };
  // "0300 85025" or "0300 85025 91": a revenue code and a procedure code in one cell.
  const parts = text.trim().split(/\s+/);
  if (parts.length >= 2) {
    const revenue = normalizeRevenueCode(parts[0]!);
    const rest = parseCode(parts.slice(1).join(" "));
    if (revenue && rest) return { revenueCode: revenue, code: rest.code, codeType: rest.codeType, modifiers: rest.modifiers };
  }
  return null;
}

type Draft = {
  date?: string;
  revenueCode?: string;
  code?: string;
  codeType?: CodeType;
  modifiers: string[];
  description: string;
  descriptionX0?: number;
  units?: number;
  unitPriceCents?: number;
  amountCents?: number;
  insurancePaidCents?: number;
  adjustmentCents?: number;
  patientBalanceCents?: number;
  fieldConfidence: Partial<Record<LineField, number>>;
};

function emptyDraft(): Draft {
  return { modifiers: [], description: "", fieldConfidence: {} };
}

type Table = { layout: ColumnLayout; spans: DataSpan[] | null };

function parseWithColumns(row: Row, table: Table, options: LineParseOptions): Draft {
  const draft = emptyDraft();
  const { layout, spans } = table;
  const assigned = spans ? assignToSpans(row.cells, spans) : assignToColumns(row.cells, layout);
  const fieldAt = (i: number): ColumnField => (spans ? spans[i]!.field : layout.columns[i]!.field);
  const hasServiceDate = layout.columns.some((c) => c.field === "date");
  for (const [index, value] of [...assigned.entries()].sort((a, b) => a[1].x0 - b[1].x0)) {
    const column = { field: fieldAt(index) };
    const text = value.text.trim();
    const conf = value.confidence;
    switch (column.field) {
      case "date":
      case "postDate": {
        if (column.field === "postDate" && hasServiceDate) break;
        const date = parseDate(text, { referenceYear: options.referenceYear }) ?? parseDate(text.split(/\s+/)[0] ?? "", { referenceYear: options.referenceYear });
        if (date) {
          draft.date = date;
          draft.fieldConfidence.date = conf;
        } else if (text) {
          draft.description = `${draft.description} ${text}`.trim();
        }
        break;
      }
      case "revenueCode": {
        const revenue = normalizeRevenueCode(text);
        if (revenue) {
          draft.revenueCode = revenue;
          draft.fieldConfidence.revenueCode = conf;
        }
        break;
      }
      case "code": {
        const found = codeFrom(text);
        if (found) {
          if (found.revenueCode && !draft.revenueCode) draft.revenueCode = found.revenueCode;
          draft.code = found.code;
          draft.codeType = found.codeType;
          draft.modifiers.push(...found.modifiers);
          draft.fieldConfidence.code = conf;
        } else {
          const revenue = normalizeRevenueCode(text);
          if (revenue && !draft.revenueCode) {
            draft.revenueCode = revenue;
            draft.fieldConfidence.revenueCode = conf * 0.9;
          }
        }
        break;
      }
      case "modifiers": {
        const mods = isModifierList(text);
        if (mods) {
          draft.modifiers.push(...mods);
          draft.fieldConfidence.modifiers = conf;
        }
        break;
      }
      case "description":
      case "remarks": {
        if (column.field === "remarks" && !/[a-z]/i.test(text)) break;
        if (column.field === "remarks") break;
        draft.description = `${draft.description} ${text}`.trim();
        draft.descriptionX0 = draft.descriptionX0 === undefined ? value.x0 : Math.min(draft.descriptionX0, value.x0);
        draft.fieldConfidence.description = conf;
        break;
      }
      case "units": {
        const qty = parseQuantity(text);
        if (qty !== null) {
          draft.units = qty;
          draft.fieldConfidence.units = conf;
        }
        break;
      }
      case "unitPrice": {
        const price = strongMoney(text);
        if (price !== null) draft.unitPriceCents = price;
        break;
      }
      case "amount": {
        const amount = strongMoney(text) ?? strongMoney(text.split(/\s+/).pop() ?? "");
        if (amount !== null) {
          draft.amountCents = amount;
          draft.fieldConfidence.amount = conf;
        }
        break;
      }
      case "insurancePaid": {
        const v = strongMoney(text);
        if (v !== null) draft.insurancePaidCents = v;
        break;
      }
      case "adjustment": {
        const v = strongMoney(text);
        if (v !== null) draft.adjustmentCents = v;
        break;
      }
      case "patientBalance": {
        const v = strongMoney(text);
        if (v !== null) draft.patientBalanceCents = v;
        break;
      }
      default:
        break;
    }
  }
  if (draft.amountCents === undefined && draft.unitPriceCents !== undefined) {
    draft.amountCents = Math.round(draft.unitPriceCents * (draft.units ?? 1));
    draft.fieldConfidence.amount = 0.8;
  }
  return draft;
}

/** Reads a row by the shape of its values, for bills with no recognizable header. */
function parseByPattern(row: Row, options: LineParseOptions): Draft {
  const draft = emptyDraft();
  const words = cellsToWords(row.cells);
  const tokens = words.map((w) => ({ word: w, token: classify(w.text, options.referenceYear) }));
  const moneyIdx = tokens.flatMap((t, i) => (t.token.kind === "money" ? [i] : []));
  if (moneyIdx.length === 0) return draft;

  const used = new Set<number>();
  const conf = (i: number) => tokens[i]!.word.confidence;

  // Amount: the only money value, or the total when quantity × unit price adds up.
  let amountIndex = moneyIdx[0]!;
  if (moneyIdx.length >= 2) {
    const values = moneyIdx.map((i) => (tokens[i]!.token as { value: number }).value);
    const qtyBefore = tokens[moneyIdx[0]! - 1];
    const qty = qtyBefore && qtyBefore.token.kind === "number" ? qtyBefore.token.value : 1;
    if (Math.round(values[0]! * qty) === values[1]) amountIndex = moneyIdx[1]!;
  }
  draft.amountCents = (tokens[amountIndex]!.token as { value: number }).value;
  draft.fieldConfidence.amount = conf(amountIndex) * (moneyIdx.length > 2 ? 0.8 : 1);
  for (const i of moneyIdx) used.add(i);

  // Units: a small number right before the first money value.
  const before = moneyIdx[0]! - 1;
  if (before >= 0 && tokens[before]!.token.kind === "number" && !used.has(before)) {
    draft.units = (tokens[before]!.token as { value: number }).value;
    draft.fieldConfidence.units = conf(before) * 0.9;
    used.add(before);
  }

  for (let i = 0; i < tokens.length; i += 1) {
    if (used.has(i)) continue;
    const { token } = tokens[i]!;
    if (token.kind === "date" && !draft.date && i <= 2) {
      draft.date = token.value;
      draft.fieldConfidence.date = conf(i);
      used.add(i);
    } else if (token.kind === "revenue" && !draft.revenueCode && !draft.code) {
      draft.revenueCode = token.value;
      draft.fieldConfidence.revenueCode = conf(i) * 0.9;
      used.add(i);
    } else if (token.kind === "code" && !draft.code && draft.description === "") {
      draft.code = token.value.code;
      draft.codeType = token.value.codeType;
      draft.modifiers.push(...token.value.modifiers);
      draft.fieldConfidence.code = conf(i);
      used.add(i);
      // Modifiers printed as separate words right after the code.
      let j = i + 1;
      while (j < tokens.length && tokens[j]!.token.kind === "modifiers" && !used.has(j)) {
        draft.modifiers.push(...(tokens[j]!.token as { value: string[] }).value);
        used.add(j);
        j += 1;
      }
    }
  }
  const descriptionWords = tokens.filter((_, i) => !used.has(i) && i < moneyIdx[0]!);
  draft.description = descriptionWords.map((t) => t.word.text).join(" ").trim();
  if (descriptionWords.length > 0) {
    draft.descriptionX0 = descriptionWords[0]!.word.x0;
    draft.fieldConfidence.description = Math.min(...descriptionWords.map((t) => t.word.confidence)) * 0.95;
  }
  return draft;
}

function isLineDraft(draft: Draft, hasHeader: boolean): boolean {
  if (draft.amountCents === undefined) return false;
  // Without a column header, only rows with a date or a code count as charges.
  if (!hasHeader) return Boolean(draft.code || draft.date);
  return Boolean(draft.code || draft.revenueCode || draft.date || draft.description.length >= 3);
}

const MONEY_IN_TEXT = /\d\.\d{2}\b/;

/** Rows after a header on the same page that look like table rows, for finding the columns. */
function sampleRowsFor(rows: Row[], headerIndex: number, headerIndexes: Set<number>): Row[] {
  const header = rows[headerIndex]!;
  const out: Row[] = [];
  for (let i = headerIndex + 1; i < rows.length; i += 1) {
    const row = rows[i]!;
    if (row.page !== header.page || headerIndexes.has(i)) break;
    if (row.cells.length >= 3 && MONEY_IN_TEXT.test(row.text) && !isSummaryLabel(row.cells[0]!.text)) out.push(row);
  }
  return out;
}

/** Parses all rows of a document into bill lines. */
export function parseLines(rows: Row[], options: LineParseOptions = {}): { lines: ParsedLine[]; headerRows: Set<number>; tableRows: Set<number> } {
  const lines: ParsedLine[] = [];
  const headerRows = new Set<number>();
  const tableRows = new Set<number>();
  const headers = new Map<number, ColumnLayout>();
  rows.forEach((row, i) => {
    const header = detectHeader(row);
    if (header) {
      headers.set(i, header);
      headerRows.add(i);
    }
  });
  const tables = new Map<number, Table>();
  for (const [i, layout] of headers) tables.set(i, { layout, spans: inferSpans(layout, sampleRowsFor(rows, i, headerRows)) });

  let table: Table | null = null;
  let lastDate: string | undefined;
  let lastLineRow: Row | null = null;
  // Bills grouped by department print the revenue code once, as a section heading ("0300  LABORATORY").
  let sectionRevenue: string | undefined;

  rows.forEach((row, rowIndex) => {
    const startsTable = tables.get(rowIndex);
    if (startsTable) {
      table = startsTable;
      lastLineRow = null;
      sectionRevenue = undefined;
      return;
    }
    if (NOISE_RE.test(row.text.trim())) return;
    const section = SECTION_RE.exec(row.text.trim());
    if (table && section && row.cells.length <= 3 && !MONEY_IN_TEXT.test(row.text) && normalizeRevenueCode(section[1]!)) {
      sectionRevenue = normalizeRevenueCode(section[1]!)!;
      tableRows.add(rowIndex);
      lastLineRow = null;
      return;
    }

    const draft = table ? parseWithColumns(row, table, options) : parseByPattern(row, options);
    const firstCell = row.cells[0]?.text ?? "";
    const looksLikeTotal = (TOTAL_RE.test(row.text) || isSummaryLabel(firstCell)) && !draft.code && !draft.date;

    if (isLineDraft(draft, table !== null) && !looksLikeTotal) {
      if (!draft.date && lastDate && (draft.code || draft.revenueCode)) {
        // Many bills print the date once for a group of same-day lines.
        draft.date = lastDate;
        draft.fieldConfidence.date = 0.95;
      }
      if (draft.date) lastDate = draft.date;
      if (!draft.revenueCode && sectionRevenue) {
        draft.revenueCode = sectionRevenue;
        draft.fieldConfidence.revenueCode = 0.9;
      }
      const amount = draft.amountCents!;
      const kind = kindFor(draft.description, amount);
      const normalizedAmount = kind === "charge" ? amount : -Math.abs(amount);
      const confidences = Object.values(draft.fieldConfidence).filter((v): v is number => typeof v === "number");
      lines.push({
        rowIndex,
        page: row.page,
        date: draft.date,
        revenueCode: draft.revenueCode,
        code: draft.code,
        codeType: draft.code ? draft.codeType : draft.revenueCode ? "revenue" : undefined,
        modifiers: [...new Set(draft.modifiers)],
        description: draft.description,
        descriptionX0: draft.descriptionX0,
        units: draft.units ?? 1,
        amountCents: normalizedAmount,
        kind,
        insurancePaidCents: draft.insurancePaidCents,
        adjustmentCents: draft.adjustmentCents,
        patientBalanceCents: draft.patientBalanceCents,
        confidence: confidences.length ? Math.min(...confidences) : 0.7,
        fieldConfidence: { ...draft.fieldConfidence, units: draft.fieldConfidence.units ?? (draft.units ? 1 : 0.9) },
        flags: {},
      });
      tableRows.add(rowIndex);
      lastLineRow = row;
      return;
    }

    // A wrapped description: text only, directly under the previous line's description.
    const previous = lines[lines.length - 1];
    const onlyText = draft.amountCents === undefined && !draft.code && !draft.date && row.cells.every((c) => !/\d\.\d{2}/.test(c.text));
    if (previous && lastLineRow && onlyText && row.page === lastLineRow.page) {
      const gap = row.top - lastLineRow.bottom;
      const x0 = row.cells[0]?.x0 ?? 0;
      const aligned = previous.descriptionX0 !== undefined && Math.abs(x0 - previous.descriptionX0) <= Math.max(6, row.height * 1.2);
      if (gap < row.height * 0.9 && aligned && !TOTAL_RE.test(row.text)) {
        previous.description = `${previous.description} ${row.text}`.trim();
        tableRows.add(rowIndex);
        lastLineRow = row;
        return;
      }
    }
    if (looksLikeTotal) sectionRevenue = undefined;
    if (looksLikeTotal || !onlyText) lastLineRow = null;
  });

  return { lines, headerRows, tableRows };
}
