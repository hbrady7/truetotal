/**
 * GFE-01: an uninsured or self-pay bill at least $400 above the provider's Good
 * Faith Estimate. The person can start the federal patient-provider dispute
 * process within 120 calendar days of getting the first bill (45 CFR 149.620).
 */
import { addDays, formatLongDate } from "@/lib/dates";
import type { CaseDocument } from "@/lib/model";
import { billedCharges, firstBill, sameProvider } from "./case";
import { SOURCES } from "./sources";
import type { CheckCase, Finding, Rule } from "./types";
import { billDocuments, makeFinding, money } from "./util";

export const GFE_THRESHOLD_CENTS = 40_000;
export const GFE_DISPUTE_DAYS = 120;

/** The estimate for a bill: a Good Faith Estimate document from the same provider, or the amount the person typed. */
function estimateFor(c: CheckCase, bill: CaseDocument, billCount: number): number | undefined {
  const estimates = c.documents.filter((d) => d.kind === "good_faith_estimate");
  const matching = estimates.filter((e) => sameProvider(bill.header.provider, e.header.provider) !== false);
  const totals = (matching.length > 0 && (billCount === 1 || matching.every((e) => sameProvider(bill.header.provider, e.header.provider))) ? matching : [])
    .map((e) => e.header.totals.chargesCents ?? e.lines.filter((l) => l.kind === "charge").reduce((s, l) => s + l.amountCents, 0))
    .filter((t) => t > 0);
  if (totals.length > 0) return totals.reduce((s, t) => s + t, 0);
  return billCount === 1 ? c.answers.goodFaithEstimateCents : undefined;
}

export const gfe01: Rule = {
  id: "GFE-01",
  version: "1.0.0",
  title: "At least $400 over the Good Faith Estimate",
  run({ case: c, today }) {
    const findings: Finding[] = [];
    if (c.answers.coverage !== "none") return findings;
    const bills = billDocuments(c.documents);
    for (const bill of bills) {
      const estimate = estimateFor(c, bill, bills.length);
      if (estimate === undefined || estimate <= 0) continue;
      const billed = billedCharges(bill);
      const over = billed - estimate;
      if (over < GFE_THRESHOLD_CENTS) continue;
      const first = firstBill(c);
      const deadline = first ? addDays(first.date, GFE_DISPUTE_DAYS) : undefined;
      const late = deadline !== undefined && deadline < today;
      findings.push(
        makeFinding(
          {
            ruleId: "GFE-01",
            ruleVersion: "1.0.0",
            title: "Your bill is at least $400 more than your Good Faith Estimate",
            summary: `This provider's charges total ${money(billed)}. Their Good Faith Estimate was ${money(estimate)}. That's ${money(over)} more.${late ? ` The 120-day window to dispute may have ended on ${formatLongDate(deadline!)}.` : ""}`,
            why: "If you're uninsured or paying without insurance, you can dispute a bill that's at least $400 more than a provider's Good Faith Estimate. Start the federal dispute process within 120 days of getting the first bill. It costs $25, and if the decision goes your way, the $25 comes off what you owe.",
            confidence: "your_rights",
            confidenceReason: first?.fromAnswer
              ? "This compares the charges on your bill with the estimate. The dispute looks at each provider's bill and that provider's estimate."
              : "This compares the charges on your bill with the estimate. We used the date on this bill as the first bill date; use the date you got the first bill if it was earlier.",
            evidence: [{ docId: bill.id, lineIds: [] }],
            impactOtherCents: over,
            impactScope: `${bill.id}:estimate`,
            impactExplanation: `${money(billed)} billed minus ${money(estimate)} estimated = ${money(over)} over the estimate.`,
            sources: [SOURCES.ppdrRule, SOURCES.ppdrConsumer, SOURCES.gfeRule],
            nextSteps: [
              { kind: "letter", template: "good-faith-estimate-dispute", label: "Prepare the dispute" },
              { kind: "info", label: "How the dispute works (CMS)", href: SOURCES.ppdrConsumer.url },
            ],
            deadline: deadline
              ? { date: deadline, label: "Start a Good Faith Estimate dispute by", basis: "Within 120 calendar days of getting the first bill (45 CFR 149.620)." }
              : undefined,
          },
          `${bill.id}:gfe`,
        ),
      );
    }
    return findings;
  },
};
