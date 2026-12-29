/**
 * NSA-03: an air ambulance bill from an out-of-network company. It can't be
 * more than in-network cost sharing (45 CFR 149.440).
 */
import { amountDue, eobForBill, hasPrivateInsurance, networkStatus } from "./case";
import { ambulanceKind } from "./codes";
import { eobShare, NSA_PLAN_NOTE, NSA_STEPS } from "./nsa";
import { SOURCES } from "./sources";
import type { Finding, Rule } from "./types";
import { billDocuments, charges, makeFinding, money } from "./util";

export const nsa03: Rule = {
  id: "NSA-03",
  version: "1.0.0",
  title: "Air ambulance: in-network share only",
  run({ case: c }) {
    const findings: Finding[] = [];
    if (!hasPrivateInsurance(c.answers)) return findings;
    for (const bill of billDocuments(c.documents)) {
      const air = charges(bill).filter((l) => ambulanceKind(l) === "air");
      if (air.length === 0) continue;
      const due = amountDue(bill);
      if (due === undefined || due <= 0) continue;
      const eob = eobForBill(c, bill);
      const network = networkStatus(c.answers, eob);
      if (network === "in") continue;
      const over = eob ? Math.max(0, due - eob.youOweCents) : 0;
      findings.push(
        makeFinding(
          {
            ruleId: "NSA-03",
            ruleVersion: "1.0.0",
            title: "Air ambulance: you only owe your in-network share",
            summary: `This bill includes an air ambulance ride. ${network === "out" ? "The company is outside your plan's network, but" : "Even if the company is outside your plan's network,"} the No Surprises Act says it can't bill you more than your in-network share.${eobShare(eob?.youOweCents, money)}`,
            why: `The protection covers helicopter and airplane ambulances. ${NSA_PLAN_NOTE}`,
            confidence: "your_rights",
            confidenceReason: "This depends on your plan type. Ground ambulances aren't covered by this law.",
            evidence: [{ docId: bill.id, lineIds: air.map((l) => l.id) }],
            impactOtherCents: over,
            impactScope: `${bill.id}:balance`,
            impactExplanation:
              over > 0 ? `If the law applies, you'd owe ${money(eob!.youOweCents)} instead of ${money(due)}: ${money(over)} less.` : "You shouldn't owe more than your in-network share.",
            sources: [SOURCES.nsaAirAmbulance, SOURCES.nsaRights, SOURCES.nsaHelpDesk],
            nextSteps: NSA_STEPS,
          },
          `${bill.id}:air-ambulance`,
        ),
      );
    }
    return findings;
  },
};
