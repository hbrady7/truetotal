import { formatLongDate } from "@/lib/dates";
import type { BillLine, CaseDocument } from "@/lib/model";
import { formatUSD } from "@/lib/money";
import type { Confidence, Finding } from "./types";

export const BILL_KINDS = new Set(["itemized_bill", "summary_bill", "other"]);

export function billDocuments(docs: CaseDocument[]): CaseDocument[] {
  return docs.filter((d) => BILL_KINDS.has(d.kind));
}

export function charges(doc: CaseDocument): BillLine[] {
  return doc.lines.filter((l) => l.kind === "charge" && l.amountCents > 0);
}

/** "CBC W AUTO DIFF (85025)" */
export function lineName(line: BillLine): string {
  const desc = line.description.trim() || "A charge";
  return line.code ? `${desc} (${line.code})` : line.revenueCode ? `${desc} (revenue code ${line.revenueCode})` : desc;
}

export function onDate(date: string | undefined): string {
  return date ? `on ${formatLongDate(date)}` : "with no date";
}

export function unitPriceCents(line: BillLine): number {
  return line.units > 0 ? line.amountCents / line.units : line.amountCents;
}

export function money(cents: number): string {
  return formatUSD(cents);
}

export function normalizeDescription(text: string): string {
  return text.toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();
}

export function makeFinding(
  base: Omit<Finding, "id" | "impactByLine" | "impactOtherCents" | "dataVersions" | "nextSteps"> &
    Partial<Pick<Finding, "impactByLine" | "impactOtherCents" | "dataVersions" | "nextSteps">>,
  key: string,
): Finding {
  return {
    impactByLine: {},
    impactOtherCents: 0,
    dataVersions: [],
    nextSteps: [],
    ...base,
    id: `${base.ruleId}:${key}`,
  };
}

/** Groups of charge lines that are exactly the same: date, code, revenue code, description, units and amount. */
export function exactDuplicateGroups(doc: CaseDocument): BillLine[][] {
  const groups = new Map<string, BillLine[]>();
  for (const line of charges(doc)) {
    const key = [
      line.date ?? "",
      line.code ?? "",
      line.revenueCode ?? "",
      line.code ? "" : normalizeDescription(line.description),
      line.units,
      line.amountCents,
    ].join("|");
    const group = groups.get(key);
    if (group) group.push(line);
    else groups.set(key, [line]);
  }
  return [...groups.values()].filter((g) => g.length > 1);
}

export const CONFIDENCE_ORDER: Confidence[] = ["likely_mistake", "worth_asking", "your_rights", "next_step", "good_to_know"];

export const BILLING_LETTER = { kind: "letter", template: "billing-error-dispute", label: "Create the letter" } as const;
export const BILLING_CALL = { kind: "call", script: "billing-office", label: "What to say on the phone" } as const;
