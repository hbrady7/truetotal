/**
 * FAP-01: the person may qualify for financial assistance from a nonprofit
 * hospital, based on household income compared with the HHS poverty
 * guidelines. Nonprofit hospitals must have a written financial assistance
 * policy (26 CFR 1.501(r)-4); each sets its own income limits.
 */
import { amountDue, isNonprofitHospital } from "./case";
import { FAP_STEPS, guidelineText, hospitalBillsDue, householdPoverty } from "./fap";
import { SOURCES } from "./sources";
import type { Finding, Rule } from "./types";
import { makeFinding, money } from "./util";

// Below this, we also mention Medicaid. Not a legal limit: Medicaid rules differ by state.
const MENTION_MEDICAID_BELOW_PERCENT = 200;

export const fap01: Rule = {
  id: "FAP-01",
  version: "1.0.0",
  title: "May qualify for hospital financial assistance",
  run({ case: c, data }) {
    const findings: Finding[] = [];
    if (!isNonprofitHospital(data)) return findings;
    const bills = hospitalBillsDue(c);
    const poverty = householdPoverty(c, data);
    if (bills.length === 0 || !poverty) return findings;
    const due = bills.reduce((sum, b) => sum + (amountDue(b) ?? 0), 0);
    const medicaid = c.answers.coverage === "none" && poverty.percent < MENTION_MEDICAID_BELOW_PERCENT;
    findings.push(
      makeFinding(
        {
          ruleId: "FAP-01",
          ruleVersion: "1.0.0",
          dataVersions: [`poverty ${data.versions.poverty ?? ""}`.trim(), `hospitals ${data.versions.hospitals ?? ""}`.trim()],
          title: "You may get financial help from this hospital",
          summary: `Your household makes about ${poverty.percent}% of the federal poverty level (${guidelineText(poverty)}). Medicare's list of hospitals says ${data.hospital!.name} is a nonprofit.`,
          why: `Nonprofit hospitals must have a written policy to help people pay for emergency and other needed care. Each one sets its own income limits. Ask for the policy and the form to apply.${
            medicaid
              ? " You may also want to apply for Medicaid. If you qualify, it can pay for care from up to 3 months before the month you apply. If you apply on or after January 1, 2027, it's 1 month for adults in Medicaid expansion. It's 2 months for most others."
              : ""
          }`,
          confidence: "your_rights",
          confidenceReason: `We used the income you entered and HHS's ${poverty.year} poverty guidelines. The hospital decides who qualifies, using its own policy.`,
          evidence: bills.map((b) => ({ docId: b.id, lineIds: [] })),
          impactExplanation: `If you qualify, help could cover part or all of the ${money(due)} you owe.`,
          sources: [
            SOURCES.fapPolicy,
            SOURCES.povertyGuidelines,
            SOURCES.hospitalGeneralInfo,
            ...(medicaid ? [SOURCES.medicaidRetroactive, SOURCES.medicaidRetroactive2027] : []),
          ],
          nextSteps: FAP_STEPS,
        },
        "income",
      ),
    );
    return findings;
  },
};
