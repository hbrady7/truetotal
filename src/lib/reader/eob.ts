/**
 * Reads an Explanation of Benefits: the claim facts (claim number, provider,
 * date, network status) and the table of services, with what was billed, what
 * the plan allowed and paid, and what the person owes. Uses the same rows and
 * column logic as bills.
 */
import { parseDate } from "@/lib/dates";
import type { Eob, EobLine } from "@/lib/model";
import { newId } from "@/lib/model/constants";
import { assignToColumns, assignToSpans, detectHeader, inferSpans, type ColumnField, type ColumnLayout, type DataSpan } from "./columns";
import { parseCode, strongMoney } from "./tokens";
import type { Row } from "./types";

type MoneyField = "billedCents" | "allowedCents" | "planPaidCents" | "deductibleCents" | "copayCents" | "coinsuranceCents" | "notCoveredCents" | "patientResponsibilityCents";

const MONEY_FIELDS: Partial<Record<ColumnField, MoneyField>> = {
  amount: "billedCents",
  allowed: "allowedCents",
  insurancePaid: "planPaidCents",
  deductible: "deductibleCents",
  copay: "copayCents",
  coinsurance: "coinsuranceCents",
  notCovered: "notCoveredCents",
  patientBalance: "patientResponsibilityCents",
};

const MONEY_IN_TEXT = /\d\.\d{2}\b/;
const TOTAL_RE = /^(claim\s*)?totals?\b|^total\s*(for\s*(this\s*)?claim|claim)?\b/i;
const NOISE_RE = /^(page\s*\d+(\s*(of|\/)\s*\d+)?|continued( on next page)?)$/i;
const REMARK_RE = /^[A-Z]{0,3}\d{1,4}[A-Z]?$/;

const CLAIM_LABEL = /^claim\s*(number|#|no\.?|id)$/i;
/** "Claim # 12345678" with no colon. */
const CLAIM_INLINE = /^claim\s*(?:number|#|no\.?|id)\s+([A-Z0-9-]{5,30})$/i;
const PROVIDER_LABEL = /^((rendering|billing|service|treating)\s*)?provider(\s*name)?$|^(doctor|facility)$/i;
const DATE_LABEL = /^(statement\s*date|date\s*(processed|of\s*(notice|statement)|issued)|processed(\s*(on|date))?|notice\s*date|issue\s*date)\b/i;
const NETWORK_LABEL = /^(provider\s*)?network(\s*status)?$/i;

export type EobReadResult = { eob: Eob; headerRows: Set<number>; tableRows: Set<number> };

export type EobReadOptions = { referenceYear?: number };

/** "In-network" or "Out-of-network" from a label's value. */
export function networkFrom(text: string): Eob["networkStatus"] {
  const t = text.toLowerCase();
  if (/\b(out[\s-]*of[\s-]*network|non[\s-]*(network|participating)|not\s+in\s+(your\s+)?network|out\b)/.test(t)) return "out";
  if (/\b(in[\s-]*network|participating|in\b)/.test(t)) return "in";
  return "unknown";
}

function sampleRows(rows: Row[], headerIndex: number, headers: Set<number>): Row[] {
  const header = rows[headerIndex]!;
  const out: Row[] = [];
  for (let i = headerIndex + 1; i < rows.length; i += 1) {
    const row = rows[i]!;
    if (row.page !== header.page || headers.has(i)) break;
    if (row.cells.length >= 3 && MONEY_IN_TEXT.test(row.text) && !TOTAL_RE.test(row.cells[0]!.text.trim())) out.push(row);
  }
  return out;
}

type Table = { layout: ColumnLayout; spans: DataSpan[] | null };

type Draft = Omit<EobLine, "id" | "remarkCodes" | "confidence" | "description"> & { description: string; remarkCodes: string[]; confidence: number };

function readRow(row: Row, table: Table, options: EobReadOptions): Draft {
  const draft: Draft = { description: "", remarkCodes: [], confidence: 1 };
  const assigned = table.spans ? assignToSpans(row.cells, table.spans) : assignToColumns(row.cells, table.layout);
  const fieldAt = (i: number): ColumnField => (table.spans ? table.spans[i]!.field : table.layout.columns[i]!.field);
  for (const [index, value] of [...assigned.entries()].sort((a, b) => a[1].x0 - b[1].x0)) {
    const field = fieldAt(index);
    const text = value.text.trim();
    draft.confidence = Math.min(draft.confidence, value.confidence);
    const money = MONEY_FIELDS[field];
    if (money) {
      const cents = strongMoney(text);
      if (cents !== null) draft[money] = Math.abs(cents);
      continue;
    }
    switch (field) {
      case "date": {
        const date = parseDate(text, { referenceYear: options.referenceYear }) ?? parseDate(text.split(/\s+/)[0] ?? "", { referenceYear: options.referenceYear });
        if (date) draft.date = date;
        else draft.description = `${draft.description} ${text}`.trim();
        break;
      }
      case "code": {
        const code = parseCode(text);
        if (code) draft.code = code.code;
        break;
      }
      case "description":
        draft.description = `${draft.description} ${text}`.trim();
        break;
      case "remarks":
        draft.remarkCodes.push(...text.split(/[\s,;]+/).filter((t) => REMARK_RE.test(t)));
        break;
      default:
        break;
    }
  }
  // A code printed at the start of the service description ("99284 Emergency visit").
  if (!draft.code) {
    const lead = /^([0-9A-Z]{5})\s+(.*)$/.exec(draft.description);
    const code = lead ? parseCode(lead[1]!) : null;
    if (code && lead) {
      draft.code = code.code;
      draft.description = lead[2]!;
    }
  }
  return draft;
}

function hasAmount(d: Draft): boolean {
  return d.billedCents !== undefined || d.patientResponsibilityCents !== undefined || d.planPaidCents !== undefined;
}

/** Where a label's value can be: after a colon in the same cell, in the next cell, or in the cell below. */
function valuesFor(rows: Row[], rowIndex: number, cellIndex: number, inline: string | undefined): string[] {
  const row = rows[rowIndex]!;
  const cell = row.cells[cellIndex]!;
  const out: string[] = [];
  if (inline) out.push(inline);
  const next = row.cells[cellIndex + 1];
  if (next) out.push(next.text.trim());
  const below = rows[rowIndex + 1];
  if (below && below.page === row.page && below.top - row.bottom < row.height * 1.5) {
    const under = below.cells.find((c) => c.x0 < cell.x1 + 4 && c.x1 > cell.x0 - 4);
    if (under) out.push(under.text.trim());
  }
  return out;
}

/** Facts printed as label/value pairs outside the table. */
function readFacts(rows: Row[], skip: Set<number>, options: EobReadOptions) {
  const facts: { claimNumber?: string; providerName?: string; statementDate?: string; networkStatus: Eob["networkStatus"] } = { networkStatus: "unknown" };
  rows.forEach((row, rowIndex) => {
    if (skip.has(rowIndex)) return;
    row.cells.forEach((cell, cellIndex) => {
      const text = cell.text.trim();
      const colon = text.indexOf(":");
      const label = (colon >= 0 ? text.slice(0, colon) : text).trim();
      const inline = colon >= 0 ? text.slice(colon + 1).trim() || undefined : undefined;
      const tryLabel = (re: RegExp, accept: (value: string) => boolean) => {
        if (!re.test(label)) return;
        for (const value of valuesFor(rows, rowIndex, cellIndex, inline)) if (accept(value)) return;
      };
      if (!facts.claimNumber) {
        const inlineClaim = CLAIM_INLINE.exec(text);
        if (inlineClaim && /\d/.test(inlineClaim[1]!)) facts.claimNumber = inlineClaim[1];
      }
      if (!facts.claimNumber)
        tryLabel(CLAIM_LABEL, (v) => {
          const candidate = v.split(/\s+/)[0] ?? "";
          if (/^[A-Z0-9-]{5,30}$/i.test(candidate) && /\d/.test(candidate)) facts.claimNumber = candidate;
          return Boolean(facts.claimNumber);
        });
      if (!facts.providerName)
        tryLabel(PROVIDER_LABEL, (v) => {
          if (/[a-z]{3}/i.test(v) && !MONEY_IN_TEXT.test(v)) facts.providerName = v.slice(0, 120);
          return Boolean(facts.providerName);
        });
      if (!facts.statementDate)
        tryLabel(DATE_LABEL, (v) => {
          const date = parseDate(v, options) ?? parseDate(v.split(/\s+/).slice(0, 3).join(" "), options);
          if (date) facts.statementDate = date;
          return Boolean(date);
        });
      if (facts.networkStatus === "unknown")
        tryLabel(NETWORK_LABEL, (v) => {
          facts.networkStatus = networkFrom(v);
          return facts.networkStatus !== "unknown";
        });
    });
  });
  if (facts.networkStatus === "unknown") {
    // A sentence such as "This provider is in your plan's network."
    const all = rows.map((r) => r.text).join("\n");
    if (/\b(provider|doctor|hospital)\s+(is|was)\s+(not\s+in|out\s*of|outside)\s+(your\s+)?(plan'?s?\s+)?network/i.test(all)) facts.networkStatus = "out";
    else if (/\b(provider|doctor|hospital)\s+(is|was)\s+in\s+(your\s+)?(plan'?s?\s+)?network/i.test(all)) facts.networkStatus = "in";
  }
  return facts;
}

export function parseEob(rows: Row[], options: EobReadOptions = {}): EobReadResult {
  const headerRows = new Set<number>();
  const tableRows = new Set<number>();
  const tables = new Map<number, Table>();
  rows.forEach((row, i) => {
    const layout = detectHeader(row);
    if (layout) headerRows.add(i);
  });
  for (const i of headerRows) {
    const layout = detectHeader(rows[i]!)!;
    tables.set(i, { layout, spans: inferSpans(layout, sampleRows(rows, i, headerRows)) });
  }

  const lines: EobLine[] = [];
  const totals: Eob["totals"] = {};
  let table: Table | null = null;
  let last: Draft | null = null;
  let lastRow: Row | null = null;
  rows.forEach((row, rowIndex) => {
    const starts = tables.get(rowIndex);
    if (starts) {
      table = starts;
      last = null;
      return;
    }
    if (!table || NOISE_RE.test(row.text.trim())) return;
    const first = row.cells[0]?.text.trim() ?? "";
    const draft = readRow(row, table, options);
    if (TOTAL_RE.test(first) && hasAmount(draft) && !draft.date) {
      totals.billedCents ??= draft.billedCents;
      totals.allowedCents ??= draft.allowedCents;
      totals.planPaidCents ??= draft.planPaidCents;
      totals.patientResponsibilityCents ??= draft.patientResponsibilityCents;
      tableRows.add(rowIndex);
      last = null;
      return;
    }
    if (hasAmount(draft) && (draft.date || draft.code || draft.description.length >= 3)) {
      const { confidence, ...rest } = draft;
      const line: EobLine = { id: newId("eob"), ...rest, confidence };
      lines.push(line);
      tableRows.add(rowIndex);
      last = draft;
      lastRow = row;
      return;
    }
    // A wrapped service description under the previous line.
    const onlyText = !hasAmount(draft) && !draft.date && !MONEY_IN_TEXT.test(row.text);
    const previous = lines[lines.length - 1];
    if (previous && last && lastRow && onlyText && draft.description && row.page === lastRow.page && row.top - lastRow.bottom < row.height * 0.9) {
      previous.description = `${previous.description} ${draft.description}`.trim();
      tableRows.add(rowIndex);
      lastRow = row;
      return;
    }
    last = null;
  });

  const facts = readFacts(rows, new Set([...headerRows, ...tableRows]), options);
  const planPaid = totals.planPaidCents ?? (lines.some((l) => l.planPaidCents !== undefined) ? lines.reduce((s, l) => s + (l.planPaidCents ?? 0), 0) : undefined);
  // Denied: the plan refused to pay for a service (nothing paid, something not covered), or for the whole claim.
  const text = rows.map((r) => r.text).join("\n");
  // A refused service shows an amount not covered, or an allowed amount of zero, with nothing paid.
  const serviceDenied = lines.some(
    (l) => ((l.notCoveredCents ?? 0) > 0 || (l.allowedCents === 0 && (l.billedCents ?? 0) > 0)) && !((l.planPaidCents ?? 0) > 0),
  );
  const denied = serviceDenied || (planPaid === 0 && /\b(denied|denial)\b/i.test(text));
  return {
    eob: {
      claimNumber: facts.claimNumber,
      statementDate: facts.statementDate,
      providerName: facts.providerName,
      networkStatus: facts.networkStatus,
      lines,
      totals,
      denied,
    },
    headerRows,
    tableRows,
  };
}
