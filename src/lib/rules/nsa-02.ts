/**
 * NSA-02: an out-of-network clinician at an in-network hospital or surgery
 * center. They can't bill more than in-network cost sharing (45 CFR 149.420),
 * and for "ancillary" care (anesthesia, radiology, lab, emergency medicine,
 * hospitalists and similar) they can't ask you to give that protection up.
 */
import { amountDue, eobForBill, hasPrivateInsurance, networkStatus } from "./case";
import { ancillaryKind, type AncillaryKind } from "./codes";
import { eobShare, NSA_PLAN_NOTE, NSA_STEPS } from "./nsa";
import { billSetting } from "./setting";
import { SOURCES } from "./sources";
import type { Finding, Rule } from "./types";
import { billDocuments, charges, makeFinding, money } from "./util";

export const nsa02: Rule = {
  id: "NSA-02",
  version: "1.0.0",
  title: "Out-of-network clinician at an in-network facility",
  run({ case: c }) {
    const findings: Finding[] = [];
    const a = c.answers;
    if (!hasPrivateInsurance(a) || a.emergency === "yes" || a.facilityInNetwork !== "yes") return findings;
    for (const bill of billDocuments(c.documents)) {
      if (billSetting(bill) !== "professional") continue;
      const due = amountDue(bill);
      if (due === undefined || due <= 0) continue;
      const eob = eobForBill(c, bill);
      const network = networkStatus(a, eob);
      if (network === "in") continue;
      const kinds = [...new Set(charges(bill).map(ancillaryKind).filter((k): k is AncillaryKind => k !== null))];
      const over = eob ? Math.max(0, due - eob.youOweCents) : 0;
      const known = network === "out";
      findings.push(
        makeFinding(
          {
            ruleId: "NSA-02",
            ruleVersion: "1.0.0",
            title: "Out-of-network doctor at an in-network hospital",
            summary: `${known ? "This bill is from a provider outside your plan's network" : "If this provider is outside your plan's network"}, for care at a hospital or surgery center in your network. The No Surprises Act says they can't bill you more than your in-network share.${eobShare(eob?.youOweCents, money)}`,
            why:
              kinds.length > 0
                ? `This looks like ${kinds.join(" and ")}. For this kind of care, the protection applies even if you signed a form, because the law doesn't let these providers ask you to give it up. ${NSA_PLAN_NOTE}`
                : `The protection applies unless you signed a notice and consent form before your care that gave it up. ${NSA_PLAN_NOTE}`,
            confidence: "your_rights",
            confidenceReason: known
              ? "This is based on what you told us about your plan and the facility."
              : "We don't know if this provider was in your network. If they were, your normal in-network costs apply.",
            evidence: [{ docId: bill.id, lineIds: charges(bill).filter((l) => ancillaryKind(l)).map((l) => l.id) }],
            impactOtherCents: over,
            impactScope: `${bill.id}:balance`,
            impactExplanation:
              over > 0 ? `If the law applies, you'd owe ${money(eob!.youOweCents)} instead of ${money(due)}: ${money(over)} less.` : "You shouldn't owe more than your in-network share.",
            sources: [SOURCES.nsaNonEmergency, SOURCES.nsaRights, SOURCES.nsaHelpDesk],
            nextSteps: NSA_STEPS,
          },
          `${bill.id}:in-network-facility`,
        ),
      );
    }
    return findings;
  },
};
