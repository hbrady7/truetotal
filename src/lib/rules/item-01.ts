/**
 * ITEM-01: a summary bill with no list of charges. The next step is to ask for
 * the itemized bill, so every charge can be checked.
 */
import { SOURCES } from "./sources";
import type { Finding, Rule } from "./types";
import { makeFinding } from "./util";

export const item01: Rule = {
  id: "ITEM-01",
  version: "1.0.0",
  title: "Ask for an itemized bill",
  run({ case: c }) {
    const findings: Finding[] = [];
    for (const doc of c.documents) {
      const summary = doc.kind === "summary_bill" || (doc.kind === "itemized_bill" && doc.lines.filter((l) => l.kind === "charge").length === 0);
      if (!summary) continue;
      findings.push(
        makeFinding(
          {
            ruleId: "ITEM-01",
            ruleVersion: "1.0.0",
            title: "Ask for an itemized bill",
            summary: `${doc.name} shows totals but not each charge. An itemized bill lists every service and supply with a date, a code and a price.`,
            why: "You can only check charges you can see. Billing offices give itemized bills on request, and many mistakes only show up there.",
            confidence: "next_step",
            confidenceReason: "We can still check the totals on this bill. The detailed checks need the itemized bill.",
            evidence: [{ docId: doc.id, lineIds: [] }],
            impactExplanation: "No dollar amount yet. The itemized bill will show what can be checked.",
            sources: [SOURCES.readBill, SOURCES.billErrors],
            nextSteps: [{ kind: "letter", template: "request-itemized-bill", label: "Create the request letter" }],
          },
          `${doc.id}:itemized`,
        ),
      );
    }
    return findings;
  },
};
