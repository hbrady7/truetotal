/**
 * AMB-01: a ground ambulance bill. The federal No Surprises Act doesn't cover
 * ground ambulances, so we point to the state's own protections when we know them.
 */
import { hasInsurance, stateName, stateSources } from "./case";
import { ambulanceKind } from "./codes";
import { SOURCES } from "./sources";
import type { Finding, Rule } from "./types";
import { BILLING_CALL, billDocuments, charges, makeFinding } from "./util";

export const amb01: Rule = {
  id: "AMB-01",
  version: "1.0.0",
  title: "Ground ambulance bill",
  run({ case: c, data }) {
    const findings: Finding[] = [];
    for (const bill of billDocuments(c.documents)) {
      const lines = charges(bill);
      if (lines.some((l) => ambulanceKind(l) === "air")) continue;
      const ground = lines.filter((l) => ambulanceKind(l) === "ground");
      if (ground.length === 0) continue;
      const state = data.state?.data?.surpriseBilling.groundAmbulance;
      const name = stateName(data);
      const protectedHere = state && (state.protected === "yes" || state.protected === "partial");
      const stateText = !state
        ? "Check whether your state has its own protections."
        : protectedHere
          ? `${name} has its own protections: ${state.summary}`
          : state.protected === "no"
            ? `We didn't find a ${name} law that protects you from these bills.`
            : `We couldn't confirm whether ${name} protects you from these bills.`;
      findings.push(
        makeFinding(
          {
            ruleId: "AMB-01",
            ruleVersion: "1.0.0",
            dataVersions: data.state?.data ? [`states ${data.versions.states ?? ""}`.trim()] : [],
            title: "Ground ambulance bills aren't covered by the federal surprise billing law",
            summary: `This bill is for a ground ambulance ride. ${stateText}`,
            why: "The No Surprises Act doesn't cover ground ambulances, so an out-of-network ambulance company may bill you for the rest of its price unless state law says otherwise. CMS says ambulance companies may be able to lower a bill or set up a payment plan if you ask.",
            confidence: protectedHere && hasInsurance(c.answers) ? "your_rights" : "good_to_know",
            confidenceReason: protectedHere
              ? "State protections usually apply to state-regulated health plans. Check your plan type and the details of the law."
              : "This is general information about ambulance bills.",
            evidence: [{ docId: bill.id, lineIds: ground.map((l) => l.id) }],
            impactExplanation: "Not counted as savings.",
            sources: [SOURCES.nsaRights, SOURCES.groundAmbulancePlan, ...stateSources(state?.citations ?? [])],
            nextSteps: [BILLING_CALL],
          },
          `${bill.id}:ground-ambulance`,
        ),
      );
    }
    return findings;
  },
};
