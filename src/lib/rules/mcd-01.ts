/**
 * MCD-01: billed while on Medicaid. Providers that take Medicaid must accept
 * Medicaid's payment, plus any cost sharing the plan allows, as payment in
 * full (42 CFR 447.15).
 */
import { amountDue } from "./case";
import { SOURCES } from "./sources";
import type { Finding, Rule } from "./types";
import { BILLING_CALL, billDocuments, makeFinding, money } from "./util";

export const mcd01: Rule = {
  id: "MCD-01",
  version: "1.0.0",
  title: "Billed while on Medicaid",
  run({ case: c }) {
    const findings: Finding[] = [];
    if (c.answers.coverage !== "medicaid" && c.answers.coverage !== "dual") return findings;
    for (const bill of billDocuments(c.documents)) {
      const due = amountDue(bill);
      if (due === undefined || due <= 0) continue;
      findings.push(
        makeFinding(
          {
            ruleId: "MCD-01",
            ruleVersion: "1.0.0",
            title: "You had Medicaid, so you may not owe this",
            summary: `You told us you had Medicaid when you got this care. The bill asks you to pay ${money(due)}.`,
            why: "Providers who take Medicaid must accept what Medicaid pays, plus any small copay Medicaid allows, as payment in full. They generally can't bill you for the rest. Give the billing office your Medicaid information and ask them to bill Medicaid.",
            confidence: "likely_mistake",
            confidenceReason: "This applies when the provider takes Medicaid and Medicaid covers the care. Medicaid may allow a small copay.",
            evidence: [{ docId: bill.id, lineIds: [] }],
            impactOtherCents: due,
            impactScope: `${bill.id}:balance`,
            impactExplanation: `The whole balance, ${money(due)}, less any copay Medicaid allows.`,
            sources: [SOURCES.medicaidPaymentInFull],
            nextSteps: [{ kind: "letter", template: "balance-billing-dispute", label: "Create the letter" }, BILLING_CALL],
          },
          `${bill.id}:medicaid`,
        ),
      );
    }
    return findings;
  },
};
