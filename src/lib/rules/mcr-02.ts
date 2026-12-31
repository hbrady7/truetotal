/**
 * MCR-02: a Qualified Medicare Beneficiary (QMB) billed for Medicare cost
 * sharing. Federal law bans Medicare providers from billing people in the QMB
 * program for Medicare deductibles, coinsurance or copays.
 */
import { amountDue, hasMedicare } from "./case";
import { SOURCES } from "./sources";
import type { Finding, Rule } from "./types";
import { BILLING_CALL, billDocuments, makeFinding, money } from "./util";

export const mcr02: Rule = {
  id: "MCR-02",
  version: "1.0.0",
  title: "QMB billed for Medicare cost sharing",
  run({ case: c }) {
    const findings: Finding[] = [];
    if (!hasMedicare(c.answers) || c.answers.qmb !== "yes") return findings;
    for (const bill of billDocuments(c.documents)) {
      const due = amountDue(bill);
      if (due === undefined || due <= 0) continue;
      findings.push(
        makeFinding(
          {
            ruleId: "MCR-02",
            ruleVersion: "1.0.0",
            title: "You're in the QMB program, so you don't owe Medicare cost sharing",
            summary: `You told us you're a Qualified Medicare Beneficiary (QMB). The bill asks you to pay ${money(due)}.`,
            why: "Federal law says Medicare providers can't bill people in the QMB program for Medicare deductibles, coinsurance or copays. Show the billing office your Medicare and Medicaid cards and ask them to take these charges off.",
            confidence: "likely_mistake",
            confidenceReason: "This covers care Medicare pays for. If part of the bill is for something Medicare doesn't cover, that part may be allowed.",
            evidence: [{ docId: bill.id, lineIds: [] }],
            impactOtherCents: due,
            impactScope: `${bill.id}:balance`,
            impactExplanation: `The whole balance, ${money(due)}, if it's all Medicare cost sharing.`,
            sources: [SOURCES.qmb],
            nextSteps: [{ kind: "letter", template: "balance-billing-dispute", label: "Create the letter" }, BILLING_CALL],
          },
          `${bill.id}:qmb`,
        ),
      );
    }
    return findings;
  },
};
