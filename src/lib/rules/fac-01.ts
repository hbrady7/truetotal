/**
 * FAC-01: a facility fee on a bill, in a state whose law limits facility fees.
 * Worth asking whether the state law covers this visit.
 */
import { stateName, stateSources } from "./case";
import { isFacilityFee } from "./codes";
import type { Finding, Rule } from "./types";
import { BILLING_CALL, billDocuments, charges, lineName, makeFinding, money } from "./util";

export const fac01: Rule = {
  id: "FAC-01",
  version: "1.0.0",
  title: "Facility fee your state may limit",
  run({ case: c, data }) {
    const findings: Finding[] = [];
    const law = data.state?.data?.facilityFees;
    if (!law || law.status !== "limited") return findings;
    const name = stateName(data);
    for (const bill of billDocuments(c.documents)) {
      const fees = charges(bill).filter(isFacilityFee);
      if (fees.length === 0) continue;
      const total = fees.reduce((sum, l) => sum + l.amountCents, 0);
      findings.push(
        makeFinding(
          {
            ruleId: "FAC-01",
            ruleVersion: "1.0.0",
            dataVersions: [`states ${data.versions.states ?? ""}`.trim()],
            title: "A facility fee your state may limit",
            summary: `This bill includes ${fees.length === 1 ? `a facility fee: ${lineName(fees[0]!)}, ${money(total)}` : `${fees.length} facility fees totaling ${money(total)}`}. ${law.summary}`,
            why: `Hospitals sometimes add a "facility fee" for visits at clinics they own. ${name} has a law that limits some of these fees. Ask the billing office whether this fee is allowed under that law.`,
            confidence: "worth_asking",
            confidenceReason: "State laws cover some visits and places but not others. The billing office or your state's health department can tell you if this one is covered.",
            evidence: [{ docId: bill.id, lineIds: fees.map((l) => l.id) }],
            impactByLine: Object.fromEntries(fees.map((l) => [l.id, l.amountCents])),
            impactExplanation: `The facility ${fees.length === 1 ? "fee" : "fees"}, ${money(total)}, if the law covers this visit.`,
            sources: stateSources(law.citations),
            nextSteps: [BILLING_CALL],
          },
          `${bill.id}:facility-fee`,
        ),
      );
    }
    return findings;
  },
};
