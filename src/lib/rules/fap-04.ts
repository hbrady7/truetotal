/**
 * FAP-04: the person's state has its own hospital charity care law. Uses the
 * researched state data (data/states), with its citations.
 */
import { stateName, stateSources } from "./case";
import { FAP_STEPS, hospitalBillsDue, householdPoverty } from "./fap";
import type { Finding, Rule } from "./types";
import { makeFinding } from "./util";

export const fap04: Rule = {
  id: "FAP-04",
  version: "1.0.0",
  title: "State charity care law",
  run({ case: c, data }) {
    const findings: Finding[] = [];
    const law = data.state?.data?.charityCare;
    if (!law || law.stateLaw !== "yes") return findings;
    const bills = hospitalBillsDue(c);
    if (bills.length === 0) return findings;
    const name = stateName(data);
    const poverty = householdPoverty(c, data);
    const compare: string[] = [];
    if (poverty && law.freeCareUpToFplPercent) {
      compare.push(
        poverty.percent <= law.freeCareUpToFplPercent
          ? `Your income, about ${poverty.percent}% of the poverty level, is within the state's limit for free care (${law.freeCareUpToFplPercent}%).`
          : law.discountUpToFplPercent && poverty.percent <= law.discountUpToFplPercent
            ? `Your income, about ${poverty.percent}% of the poverty level, is within the state's limit for discounted care (${law.discountUpToFplPercent}%).`
            : `Your income, about ${poverty.percent}% of the poverty level, is above the state's limits, but ask anyway: hospitals can be more generous.`,
      );
    }
    findings.push(
      makeFinding(
        {
          ruleId: "FAP-04",
          ruleVersion: "1.0.0",
          dataVersions: [`states ${data.versions.states ?? ""}`.trim()],
          title: `${name} has its own hospital charity care law`,
          summary: [law.summary, ...compare].join(" "),
          why: `State law can give you more than the federal rules. ${law.appliesTo ? `It applies to: ${law.appliesTo}.` : ""} Ask the hospital for its financial assistance application.`.replace("  ", " "),
          confidence: "your_rights",
          confidenceReason: `From ${name} law, checked ${data.state!.data!.lastVerified}. The hospital applies the law to your situation.`,
          evidence: bills.map((b) => ({ docId: b.id, lineIds: [] })),
          impactExplanation: "Not counted as savings.",
          sources: stateSources(law.citations),
          nextSteps: FAP_STEPS,
        },
        "state-law",
      ),
    );
    return findings;
  },
};
