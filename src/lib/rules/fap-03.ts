/**
 * FAP-03: presumptive eligibility. Nonprofit hospitals may decide someone
 * qualifies for financial assistance using information from other sources or
 * an earlier approval, without a full application (26 CFR 1.501(r)-6(c)(2)).
 */
import { isNonprofitHospital } from "./case";
import { FAP_STEPS, hospitalBillsDue, householdPoverty } from "./fap";
import { SOURCES } from "./sources";
import type { Finding, Rule } from "./types";
import { makeFinding } from "./util";

// When to suggest asking. Not a legal limit.
const SUGGEST_BELOW_PERCENT = 200;

export const fap03: Rule = {
  id: "FAP-03",
  version: "1.0.0",
  title: "Approval without a full application",
  run({ case: c, data }) {
    const findings: Finding[] = [];
    if (!isNonprofitHospital(data)) return findings;
    const bills = hospitalBillsDue(c);
    if (bills.length === 0) return findings;
    const poverty = householdPoverty(c, data);
    const onMedicaid = c.answers.coverage === "medicaid" || c.answers.coverage === "dual";
    if (!onMedicaid && !(poverty && poverty.percent < SUGGEST_BELOW_PERCENT) && c.answers.assistance !== "approved") return findings;
    findings.push(
      makeFinding(
        {
          ruleId: "FAP-03",
          ruleVersion: "1.0.0",
          title: "Ask if you can be approved without a full application",
          summary:
            c.answers.assistance === "approved"
              ? "You told us you were approved for financial help before. Nonprofit hospitals are allowed to use an earlier approval for new bills."
              : "Nonprofit hospitals are allowed to decide you qualify using information from other sources, or an earlier approval, without a full application.",
          why: "This is called presumptive eligibility. Hospitals don't have to offer it, but many do. Ask the billing office whether they can check your eligibility this way.",
          confidence: "good_to_know",
          confidenceReason: "This depends on the hospital's own policy.",
          evidence: bills.map((b) => ({ docId: b.id, lineIds: [] })),
          impactExplanation: "Not counted as savings.",
          sources: [SOURCES.fapCollections],
          nextSteps: FAP_STEPS,
        },
        "presumptive",
      ),
    );
    return findings;
  },
};
