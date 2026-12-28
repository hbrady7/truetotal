/**
 * PAY-01: a payment the person made that the bill doesn't show.
 * (Insurer payments missing from the bill are checked against the EOB by EOB-01.)
 */
import { ROUNDING_TOLERANCE_CENTS } from "@/lib/checks/totals";
import { SOURCES } from "./sources";
import type { Finding, Rule } from "./types";
import { BILLING_CALL, BILLING_LETTER, billDocuments, makeFinding, money } from "./util";

export const pay01: Rule = {
  id: "PAY-01",
  version: "1.0.0",
  title: "Payment not credited",
  run({ case: c }) {
    const findings: Finding[] = [];
    const paid = c.answers.paymentsMadeCents ?? 0;
    if (paid <= 0) return findings;
    const bills = billDocuments(c.documents);
    if (bills.length !== 1) return findings;
    const doc = bills[0]!;
    const creditedOnLines = -doc.lines.filter((l) => l.kind === "payment").reduce((s, l) => s + l.amountCents, 0);
    const credited = Math.max(Math.abs(doc.header.totals.patientPaymentsCents ?? 0), creditedOnLines);
    const missing = paid - credited;
    if (missing <= ROUNDING_TOLERANCE_CENTS) return findings;
    findings.push(
      makeFinding(
        {
          ruleId: "PAY-01",
          ruleVersion: "1.0.0",
          title: "A payment you made may be missing",
          summary: `You told us you paid ${money(paid)}. The bill shows ${credited > 0 ? `only ${money(credited)} in payments from you` : "no payments from you"}.`,
          why: "Payments can be applied to the wrong account or date, or not posted yet. Ask the billing office to find your payment and credit it.",
          confidence: "worth_asking",
          confidenceReason: "This is based on what you told us. Have your receipt or bank statement ready when you ask.",
          evidence: [{ docId: doc.id, lineIds: [] }],
          impactOtherCents: missing,
          impactExplanation: `${money(paid)} paid minus ${money(credited)} shown = ${money(missing)} not credited.`,
          sources: [SOURCES.billErrors],
          nextSteps: [BILLING_LETTER, BILLING_CALL],
        },
        `${doc.id}:payments`,
      ),
    );
    return findings;
  },
};
