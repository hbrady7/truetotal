/**
 * EOB-02: the person has insurance, but nothing on the bill suggests it was
 * sent to their plan, and they have no EOB for it.
 */
import { amountDue, eobForBill, hasInsurance, showsInsurance } from "./case";
import { SOURCES } from "./sources";
import type { Finding, Rule } from "./types";
import { BILLING_CALL, billDocuments, makeFinding } from "./util";

export const eob02: Rule = {
  id: "EOB-02",
  version: "1.0.0",
  title: "Bill may not have gone to insurance",
  run({ case: c }) {
    const findings: Finding[] = [];
    if (!hasInsurance(c.answers)) return findings;
    for (const bill of billDocuments(c.documents)) {
      const due = amountDue(bill);
      if (due === undefined || due <= 0) continue;
      if (showsInsurance(bill) || eobForBill(c, bill)) continue;
      findings.push(
        makeFinding(
          {
            ruleId: "EOB-02",
            ruleVersion: "1.0.0",
            title: "We don't see that this bill went to your insurance",
            summary: "You told us you have coverage, but this bill doesn't show an insurance payment, a plan name or a claim, and you don't have an EOB for it.",
            why: "If a bill isn't sent to your plan, you can be charged the full price. CMS says that if you don't get an Explanation of Benefits, contact your plan to make sure the provider sent a claim. Ask the billing office to bill your insurance.",
            confidence: "worth_asking",
            confidenceReason: "Some bills leave out insurance details even when a claim was sent. A quick call can confirm it.",
            evidence: [{ docId: bill.id, lineIds: [] }],
            impactExplanation: "We can't know what your plan would pay until it processes the claim.",
            sources: [SOURCES.readBill],
            nextSteps: [{ kind: "letter", template: "bill-my-insurance", label: "Ask them to bill my insurance" }, BILLING_CALL],
          },
          `${bill.id}:no-insurance`,
        ),
      );
    }
    return findings;
  },
};
