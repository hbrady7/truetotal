/**
 * NSA-01: emergency care from an out-of-network hospital or clinician. Under
 * the No Surprises Act they can't bill more than in-network cost sharing
 * (45 CFR 149.410).
 */
import { amountDue, eobForBill, hasPrivateInsurance, networkStatus } from "./case";
import { eobShare, NSA_PLAN_NOTE, NSA_STEPS } from "./nsa";
import { SOURCES } from "./sources";
import type { Finding, Rule } from "./types";
import { billDocuments, makeFinding, money } from "./util";

export const nsa01: Rule = {
  id: "NSA-01",
  version: "1.0.0",
  title: "Emergency care: in-network share only",
  run({ case: c }) {
    const findings: Finding[] = [];
    if (!hasPrivateInsurance(c.answers) || c.answers.emergency !== "yes") return findings;
    for (const bill of billDocuments(c.documents)) {
      const due = amountDue(bill);
      if (due === undefined || due <= 0) continue;
      const eob = eobForBill(c, bill);
      const network = networkStatus(c.answers, eob);
      if (network === "in") continue;
      const over = eob ? Math.max(0, due - eob.youOweCents) : 0;
      const known = network === "out";
      findings.push(
        makeFinding(
          {
            ruleId: "NSA-01",
            ruleVersion: "1.0.0",
            title: "Emergency care: you only owe your in-network share",
            summary: known
              ? `This bill is for emergency care from a provider outside your plan's network. The bill asks for ${money(due)}.${eobShare(eob?.youOweCents, money)}`
              : `This bill is for emergency care. If the hospital or doctor was outside your plan's network, they still can't bill you more than your in-network share.${eobShare(eob?.youOweCents, money)}`,
            why: `Under the No Surprises Act, emergency care at a hospital emergency room or a freestanding emergency department can't be billed above what you'd pay in network: your copay, coinsurance and deductible. ${NSA_PLAN_NOTE}`,
            confidence: "your_rights",
            confidenceReason: known
              ? "This is based on what you told us and your EOB. It depends on your plan type and on the care being emergency care."
              : "We don't know if the provider was in your network. If they were, your normal in-network costs apply.",
            evidence: [{ docId: bill.id, lineIds: [] }],
            impactOtherCents: over,
            impactScope: `${bill.id}:balance`,
            impactExplanation:
              over > 0 ? `If the law applies, you'd owe ${money(eob!.youOweCents)} instead of ${money(due)}: ${money(over)} less.` : "Your EOB shows your in-network share. You shouldn't owe more than that.",
            sources: [SOURCES.nsaEmergency, SOURCES.nsaRights, SOURCES.nsaHelpDesk],
            nextSteps: NSA_STEPS,
          },
          `${bill.id}:emergency`,
        ),
      );
    }
    return findings;
  },
};
