/**
 * A plain-English summary of the whole bill, written from the structured facts
 * and findings only (the template used when Claude isn't available).
 */
import { formatLongDate } from "@/lib/dates";
import type { CaseDocument } from "@/lib/model";
import { formatUSD } from "@/lib/money";
import type { SavingsSummary } from "@/lib/rules/engine";
import type { Finding } from "@/lib/rules/types";

function dateRange(doc: CaseDocument): string | null {
  const dates = doc.lines.map((l) => l.date).filter((d): d is string => Boolean(d)).sort();
  const from = doc.header.admissionDate ?? doc.header.serviceFromDate ?? dates[0];
  const to = doc.header.dischargeDate ?? doc.header.serviceToDate ?? dates[dates.length - 1];
  if (!from) return null;
  return !to || to === from ? `on ${formatLongDate(from)}` : `from ${formatLongDate(from)} to ${formatLongDate(to)}`;
}

export function billSummary(documents: CaseDocument[], findings: Finding[], savings: SavingsSummary): string[] {
  const paragraphs: string[] = [];
  const bills = documents.filter((d) => d.kind === "itemized_bill" || d.kind === "summary_bill" || d.kind === "other");
  for (const doc of bills) {
    const who = doc.header.provider ? `from ${doc.header.provider}` : "";
    const when = dateRange(doc);
    const kind = doc.kind === "summary_bill" ? "a summary bill" : "an itemized bill";
    paragraphs.push(`This is ${kind}${who ? ` ${who}` : ""}${when ? ` for care ${when}` : ""}.`);
    const charges = doc.lines.filter((l) => l.kind === "charge" && l.amountCents > 0);
    if (charges.length > 0) {
      const total = charges.reduce((s, l) => s + l.amountCents, 0);
      const top = [...charges].sort((a, b) => b.amountCents - a.amountCents).slice(0, 3);
      const names = top.map((l) => `${l.description || l.code || "a charge"} (${formatUSD(l.amountCents)})`);
      paragraphs.push(
        `It lists ${charges.length} ${charges.length === 1 ? "charge" : "charges"} that add up to ${formatUSD(total)}. ${
          names.length > 1 ? `The largest are ${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}.` : `The charge is ${names[0]}.`
        }`,
      );
    }
    const t = doc.header.totals;
    const money: string[] = [];
    if (t.insurancePaymentsCents) money.push(`insurance paid ${formatUSD(Math.abs(t.insurancePaymentsCents))}`);
    if (t.adjustmentsCents) money.push(`adjustments took off ${formatUSD(Math.abs(t.adjustmentsCents))}`);
    if (t.patientPaymentsCents) money.push(`you already paid ${formatUSD(Math.abs(t.patientPaymentsCents))}`);
    if (t.amountDueCents !== undefined) {
      const lead = money.length ? `${money.join(", ")}. ` : "";
      paragraphs.push(`${lead.charAt(0).toUpperCase()}${lead.slice(1)}The bill asks you to pay ${formatUSD(t.amountDueCents)}.`.trim());
    }
  }

  const actionable = findings.filter((f) => f.confidence === "likely_mistake" || f.confidence === "worth_asking");
  if (actionable.length === 0) {
    paragraphs.push(
      "We didn't find any of the problems we check for. That doesn't prove every charge is right, so it's still worth reading the list of charges for anything you don't recognize.",
    );
  } else {
    const parts: string[] = [];
    if (savings.likelyCents > 0) parts.push(`about ${formatUSD(savings.likelyCents)} in likely mistakes`);
    if (savings.worthAskingCents > 0) parts.push(`${formatUSD(savings.worthAskingCents)} more that's worth asking about`);
    paragraphs.push(
      `We found ${actionable.length} ${actionable.length === 1 ? "thing" : "things"} worth a closer look${parts.length ? `: ${parts.join(" and ")}` : ""}.`,
    );
    paragraphs.push(`A good first step: ask the billing office about "${actionable[0]!.title}".`);
  }
  if (findings.some((f) => f.ruleId === "ITEM-01")) paragraphs.push("Ask for an itemized bill so every charge can be checked.");
  return paragraphs;
}
