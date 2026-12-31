/**
 * INT-01: interest or late fees on a medical bill, compared with the state's
 * limit on interest for medical debt when there is one.
 */
import { stateName, stateSources } from "./case";
import { isInterestOrFee } from "./codes";
import type { Finding, Rule } from "./types";
import { BILLING_CALL, billDocuments, makeFinding, money } from "./util";

export const int01: Rule = {
  id: "INT-01",
  version: "1.0.0",
  title: "Interest or fees",
  run({ case: c, data }) {
    const findings: Finding[] = [];
    const cap = data.state?.data?.medicalDebt.interestCap;
    const name = stateName(data);
    for (const bill of billDocuments(c.documents)) {
      const lines = bill.lines.filter((l) => l.kind === "charge" && l.amountCents > 0 && isInterestOrFee(l));
      if (lines.length === 0) continue;
      const total = lines.reduce((sum, l) => sum + l.amountCents, 0);
      const capped = cap?.status === "capped";
      const banned = capped && cap.maxAnnualPercent === 0;
      findings.push(
        makeFinding(
          {
            ruleId: "INT-01",
            ruleVersion: "1.0.0",
            dataVersions: cap ? [`states ${data.versions.states ?? ""}`.trim()] : [],
            title: "Interest or fees were added to your bill",
            summary: `This bill adds ${money(total)} in interest or fees. ${
              capped ? cap.summary : cap?.status === "none" ? `We didn't find a ${name} law that caps interest on medical debt.` : "We don't know your state's limits on interest for medical debt."
            }`,
            why: "Ask the billing office what agreement allows the interest or fees, what rate they used and how they worked it out. If they can't show you, ask them to remove it.",
            confidence: capped ? "worth_asking" : "good_to_know",
            confidenceReason: capped
              ? `${name} limits interest on medical debt. We can't tell the rate from the bill, so ask how it was calculated.`
              : "This is general advice; we don't know of a specific limit that applies.",
            evidence: [{ docId: bill.id, lineIds: lines.map((l) => l.id) }],
            impactByLine: banned ? Object.fromEntries(lines.map((l) => [l.id, l.amountCents])) : {},
            impactExplanation: banned ? `The interest and fees, ${money(total)}.` : "We can't tell how much is over the limit without the rate and dates.",
            sources: stateSources(cap?.citations ?? []),
            nextSteps: [BILLING_CALL],
          },
          `${bill.id}:interest`,
        ),
      );
    }
    return findings;
  },
};
