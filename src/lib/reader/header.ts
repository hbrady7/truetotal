/**
 * Reads facts from the top and bottom of a bill: dates, account number,
 * provider and the totals box. Never the patient's name, address or birth date.
 */
import { parseDate } from "@/lib/dates";
import type { HeaderFacts, Totals } from "@/lib/model";
import { parseMoney } from "@/lib/money";
import { headerField } from "./columns";
import type { Row } from "./types";

type FactKey =
  | "statementDate"
  | "dueDate"
  | "accountNumber"
  | "admissionDate"
  | "dischargeDate"
  | "serviceDates"
  | "insurer"
  | keyof Totals;

const LABELS: [FactKey, RegExp][] = [
  ["statementDate", /^(statement|bill(ing)?|invoice|print)\s*date|^date\s*of\s*(statement|bill)|^statement\s*issued/i],
  ["dueDate", /^(due\s*date|payment\s*due(\s*date)?|please\s*pay\s*by|pay\s*by|due\s*by)/i],
  ["accountNumber", /^((patient|guarantor|hospital)\s*)?(account|acct\.?)\s*(number|no\.?|#)?(?!\s*balance)/i],
  ["admissionDate", /^(admi(t|ssion|tted)(\s*date)?|date\s*(of\s*)?admi(ssion|tted))/i],
  ["dischargeDate", /^(discharge(d)?(\s*date)?|date\s*(of\s*)?discharge(d)?)/i],
  ["serviceDates", /^(dates?\s*of\s*service|service\s*dates?|statement\s*period|service\s*period|visit\s*dates?)/i],
  ["insurer", /^(primary\s*)?(insurance(\s*(company|plan|carrier))?|insurer|payer|health\s*plan)(?!\s*(payments?|paid|adj))/i],
  ["insurancePaymentsCents", /^((total\s*)?insurance\s*(payments?|paid)|payments?\s*(by|from)\s*insurance|ins(urance)?\.?\s*(pmts?\.?|payments?)|(total\s*)?plan\s*payments?|paid\s*by\s*insurance)/i],
  ["adjustmentsCents", /^((total\s*)?(insurance\s*)?adjustments?|(total\s*)?discounts?|contractual\s*adjustments?|(less\s*)?adjustments?\s*(and|&)\s*discounts?)/i],
  ["patientPaymentsCents", /^((total\s*)?patient\s*payments?|your\s*payments?|payments?\s*received|payments?\s*(by|from)\s*(you|patient)|patient\s*paid|payments?\s*made)/i],
  ["amountDueCents", /^(total\s*)?(amount\s*due|balance\s*due|due\s*from\s*(you|patient)|please\s*pay(\s*this\s*amount)?|patient\s*balance|your\s*balance|current\s*balance|amount\s*you\s*owe|you\s*owe|(total\s*)?patient\s*responsibility|new\s*balance|balance)\b/i],
  ["chargesCents", /^(total\s*(of\s*)?(hospital\s*|billed\s*|gross\s*)?charges|total\s*billed|gross\s*charges|charges\s*total|total\s*services)/i],
];

const SUMMARY_KEYS = new Set<FactKey>(["chargesCents", "insurancePaymentsCents", "adjustmentsCents", "patientPaymentsCents", "amountDueCents"]);

/** True for labels of the totals box, such as "Insurance Payments" or "Amount Due". */
export function isSummaryLabel(text: string): boolean {
  const t = text.trim();
  return LABELS.some(([key, re]) => SUMMARY_KEYS.has(key) && re.test(t));
}

const ACCOUNT_VALUE_RE = /^[A-Z0-9][A-Z0-9\-]{3,24}$/i;

export type HeaderResult = HeaderFacts & { factRows: Set<number> };

function valueAfterLabel(cellText: string, label: RegExp): string | null {
  const match = label.exec(cellText);
  if (!match) return null;
  const rest = cellText.slice(match.index + match[0].length).replace(/^[\s:#.\-]+/, "").trim();
  return rest || null;
}

/** Places a label's value can be: in the same cell, the next cell, or the cell below. */
function valueCandidates(rows: Row[], rowIndex: number, cellIndex: number, label: RegExp): { text: string; rows: number[] }[] {
  const row = rows[rowIndex]!;
  const cell = row.cells[cellIndex]!;
  const out: { text: string; rows: number[] }[] = [];
  const inline = valueAfterLabel(cell.text, label);
  if (inline) out.push({ text: inline, rows: [rowIndex] });
  const next = row.cells[cellIndex + 1];
  if (next) out.push({ text: next.text, rows: [rowIndex] });
  const below = rows[rowIndex + 1];
  if (below && below.page === row.page && below.top - row.bottom < row.height * 1.5) {
    const under = below.cells.find((c) => c.x0 < cell.x1 + 4 && c.x1 > cell.x0 - 4);
    if (under) out.push({ text: under.text, rows: [rowIndex, rowIndex + 1] });
  }
  return out;
}

export function extractHeader(rows: Row[], tableRows: Set<number>): HeaderResult {
  const facts: HeaderResult = { totals: {}, factRows: new Set() };
  const seen = new Set<FactKey>();

  rows.forEach((row, rowIndex) => {
    if (tableRows.has(rowIndex)) return;
    row.cells.forEach((cell, cellIndex) => {
      const text = cell.text.trim();
      for (const [key, re] of LABELS) {
        if (seen.has(key) && key !== "amountDueCents") continue;
        if (!re.test(text)) continue;
        for (const found of valueCandidates(rows, rowIndex, cellIndex, re)) {
          const value = found.text.trim();
          let ok = false;
          switch (key) {
            case "statementDate":
            case "dueDate":
            case "admissionDate":
            case "dischargeDate": {
              const date = parseDate(value) ?? parseDate(value.split(/\s+/).slice(0, 3).join(" "));
              if (date) {
                facts[key] = date;
                ok = true;
              }
              break;
            }
            case "serviceDates": {
              const parts = value.split(/\s+(?:-|–|to|through|thru)\s+/i).map((p) => parseDate(p));
              if (parts[0]) {
                facts.serviceFromDate = parts[0];
                facts.serviceToDate = parts[1] ?? parts[0];
                ok = true;
              }
              break;
            }
            case "accountNumber": {
              const candidate = value.split(/\s+/)[0] ?? "";
              if (ACCOUNT_VALUE_RE.test(candidate) && /\d/.test(candidate)) {
                facts.accountNumber = candidate;
                ok = true;
              }
              break;
            }
            case "insurer": {
              if (/[a-z]{3}/i.test(value) && !/\d\.\d{2}/.test(value)) {
                facts.insurerName = value.slice(0, 120);
                facts.mentionsInsurance = true;
                ok = true;
              }
              break;
            }
            default: {
              const money = parseMoney(value.replace(/\s+/g, ""));
              if (money !== null && /\d/.test(value)) {
                // The amount due label often appears twice (summary box and payment stub); keep the first.
                if (key === "amountDueCents" && facts.totals.amountDueCents !== undefined) {
                  ok = true;
                  break;
                }
                const isCredit = key !== "chargesCents" && key !== "amountDueCents";
                facts.totals[key] = isCredit ? -Math.abs(money) : money;
                ok = true;
              }
            }
          }
          if (ok) {
            seen.add(key);
            for (const r of found.rows) facts.factRows.add(r);
            break;
          }
        }
        if (seen.has(key)) break;
      }
    });
  });

  const allText = rows.map((r) => r.text).join("\n");
  if (/\b(insurance|insurer|health\s*plan|claim\s*(number|#|no\.?)|member\s*id|group\s*(number|#|no\.?)|policy\s*(number|#|no\.?)|billed\s*to\s*insurance|medicare|medicaid)\b/i.test(allText)) {
    facts.mentionsInsurance = true;
  }

  facts.provider = findProvider(rows, tableRows);
  return facts;
}

const TITLE_RE = /^(itemized\s*)?(statement|bill|invoice|patient\s*statement|hospital\s*bill|itemized\s*(bill|statement)|summary\s*(bill|statement)|explanation\s*of\s*benefits|good\s*faith\s*estimate)(\s*of\s*(account|charges))?$/i;

/** The provider is usually the largest text near the top of the first page, above any table. */
function findProvider(rows: Row[], tableRows: Set<number>): string | undefined {
  const firstTableRow = tableRows.size > 0 ? Math.min(...tableRows) : rows.length;
  const firstPage = rows.filter((r, i) => r.page === (rows[0]?.page ?? 1) && i < firstTableRow);
  const top = firstPage.slice(0, 8);
  const candidates = top
    .flatMap((row) => row.cells.map((cell) => ({ cell, row })))
    .filter(
      ({ cell }) =>
        /[a-z]{3}/i.test(cell.text) &&
        !TITLE_RE.test(cell.text.trim()) &&
        !/\d{3}/.test(cell.text) &&
        !/:/.test(cell.text) &&
        !headerField(cell.text),
    )
    .sort((a, b) => b.cell.height - a.cell.height || a.row.top - b.row.top);
  const best = candidates[0];
  return best ? best.cell.text.trim().slice(0, 120) : undefined;
}
