/**
 * MATH-01: the charges don't add up to the bill's total, or the amount due isn't
 * the charges minus payments and adjustments. Only overcharges count as savings.
 */
import { checkTotals } from "@/lib/checks/totals";
import { SOURCES } from "./sources";
import type { Finding, Rule } from "./types";
import { BILLING_CALL, BILLING_LETTER, billDocuments, makeFinding, money } from "./util";

export const math01: Rule = {
  id: "MATH-01",
  version: "1.0.0",
  title: "Totals that don't add up",
  run({ case: c }) {
    const findings: Finding[] = [];
    for (const doc of billDocuments(c.documents)) {
      const t = checkTotals(doc);
      const parts: string[] = [];
      let over = 0;
      if (t.chargesMatch === false && t.chargesDifferenceCents! < 0) {
        const diff = -t.chargesDifferenceCents!;
        parts.push(`The charges listed add up to ${money(t.lineChargesCents)}, but the bill's total charges are ${money(t.statedChargesCents!)}, ${money(diff)} more.`);
        over = Math.max(over, diff);
      }
      if (t.dueMatch === false && t.dueDifferenceCents! > 0) {
        parts.push(`Charges minus payments and adjustments come to ${money(t.expectedDueCents!)}, but the bill asks you to pay ${money(t.statedDueCents!)}, ${money(t.dueDifferenceCents!)} more.`);
        over = Math.max(over, t.dueDifferenceCents!);
      }
      if (over === 0) continue;
      findings.push(
        makeFinding(
          {
            ruleId: "MATH-01",
            ruleVersion: "1.0.0",
            title: "The totals don't add up",
            summary: parts.join(" "),
            why: "The total on a bill should equal the charges listed, minus what insurance paid, adjustments and anything you already paid. When it doesn't, you may be asked to pay for something that isn't on the bill.",
            confidence: "likely_mistake",
            confidenceReason: "This is simple arithmetic on the numbers printed on your bill. Check that we read the totals correctly in the previous step.",
            evidence: [{ docId: doc.id, lineIds: [] }],
            impactOtherCents: over,
            impactExplanation: `The bill asks for ${money(over)} more than its own numbers support.`,
            sources: [SOURCES.billErrors],
            nextSteps: [BILLING_LETTER, BILLING_CALL],
          },
          `${doc.id}:totals`,
        ),
      );
    }
    return findings;
  },
};
