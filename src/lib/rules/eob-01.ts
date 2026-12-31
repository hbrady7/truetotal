/**
 * EOB-01: the bill asks for more than the Explanation of Benefits says the
 * person owes. A likely mistake when the provider is in the plan's network (or
 * with Original Medicare); worth asking when we don't know the network. Bills
 * from out-of-network providers are left to the No Surprises Act rules, because
 * balance billing can be legal there.
 */
import { amountDue, eobForBill, networkStatus } from "./case";
import { SOURCES } from "./sources";
import type { Finding, Rule } from "./types";
import { BILLING_CALL, billDocuments, makeFinding, money } from "./util";

export const MIN_EOB_DIFFERENCE_CENTS = 100;

export const eob01: Rule = {
  id: "EOB-01",
  version: "1.0.0",
  title: "Billed more than the EOB says you owe",
  run({ case: c }) {
    const findings: Finding[] = [];
    if (c.answers.coverage === "none") return findings;
    for (const bill of billDocuments(c.documents)) {
      const due = amountDue(bill);
      if (due === undefined || due <= 0) continue;
      const eob = eobForBill(c, bill);
      if (!eob) continue;
      const over = due - eob.youOweCents;
      if (over < MIN_EOB_DIFFERENCE_CENTS) continue;
      const network = networkStatus(c.answers, eob);
      if (network === "out") continue;
      const medicare = c.answers.coverage === "original_medicare";
      const likely = (network === "in" || medicare) && eob.coversBill;
      const reason = !eob.coversBill
        ? "Your EOB doesn't list every date on this bill, so part of the difference may be for other care."
        : likely
          ? medicare
            ? "Your Medicare notice shows the most the provider can bill you. Make sure it's for the same visit."
            : "Your EOB is from your plan and the provider is in your plan's network, so the bill should match it. Make sure the EOB is for the same visit."
          : "If this provider is in your plan's network, the bill should match your EOB. We don't know whether they are.";
      findings.push(
        makeFinding(
          {
            ruleId: "EOB-01",
            ruleVersion: "1.0.0",
            title: "Your bill asks for more than your EOB says you owe",
            summary: `The bill asks you to pay ${money(due)}. ${eob.fromAnswer ? "You told us your Explanation of Benefits (EOB) says" : "Your Explanation of Benefits (EOB) from your plan says"} you owe ${money(eob.youOweCents)}. That's ${money(over)} more.`,
            why: "Your EOB shows what your plan paid and your share of the cost. CMS says to compare your bill with your EOB: the amount you owe should match. If the bill is higher, ask the billing office to correct it.",
            confidence: likely ? "likely_mistake" : "worth_asking",
            confidenceReason: reason,
            evidence: [{ docId: bill.id, lineIds: [] }, ...eob.docIds.map((docId) => ({ docId, lineIds: [] }))],
            impactOtherCents: over,
            impactScope: `${bill.id}:balance`,
            impactExplanation: `${money(due)} on the bill minus ${money(eob.youOweCents)} on the EOB = ${money(over)}.`,
            sources: [SOURCES.readBill, SOURCES.billErrors],
            nextSteps: [{ kind: "letter", template: "balance-billing-dispute", label: "Create the letter" }, BILLING_CALL],
          },
          `${bill.id}:eob`,
        ),
      );
    }
    return findings;
  },
};
