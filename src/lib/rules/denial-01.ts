/**
 * DENIAL-01: the person's coverage denied a claim. Shows how to appeal and the
 * deadline for their kind of coverage.
 */
import { addDays } from "@/lib/dates";
import { eobDocuments, hasInsurance } from "./case";
import { SOURCES } from "./sources";
import type { Answers, Finding, Rule, Source } from "./types";
import { makeFinding } from "./util";

type AppealPlan = { summary: string; sources: Source[]; deadline?: (noticeDate: string) => { date: string; label: string; basis: string } };

export function appealPlan(coverage: Answers["coverage"]): AppealPlan {
  switch (coverage) {
    case "employer_or_marketplace":
      return {
        summary:
          "You can ask your plan to look at the claim again (an internal appeal). You have at least 180 days from the denial notice. If the plan still says no, you can ask for an independent review (an external review) within 4 months of that final notice.",
        sources: [SOURCES.appealsInternal, SOURCES.appealsExternal],
        deadline: (d) => ({ date: addDays(d, 180), label: "Ask for an internal appeal by", basis: "At least 180 days from the denial notice (29 CFR 2560.503-1, applied to health plans by 45 CFR 147.136). Your plan may allow more time." }),
      };
    case "original_medicare":
      return {
        summary: "You can ask Medicare to look again (a redetermination) within 120 days of getting your Medicare Summary Notice.",
        sources: [SOURCES.medicareRedetermination],
        // Medicare assumes you got the notice 5 days after its date.
        deadline: (d) => ({ date: addDays(d, 125), label: "Ask Medicare for a redetermination by", basis: "120 days from when you get the notice, which Medicare assumes is 5 days after its date (42 CFR 405.942)." }),
      };
    case "medicare_advantage":
      return {
        summary: "You can ask your Medicare Advantage plan to reconsider within 60 days of getting the denial notice.",
        sources: [SOURCES.medicareAdvantageReconsideration],
        deadline: (d) => ({ date: addDays(d, 65), label: "Ask your plan to reconsider by", basis: "60 days from when you get the notice, which is assumed to be 5 days after its date (42 CFR 422.582)." }),
      };
    case "medicaid":
      return {
        summary:
          "If your Medicaid is through a managed care plan, you have 60 days from the date on the notice to appeal to the plan. You can also ask your state for a fair hearing; your notice gives that deadline, which can't be more than 90 days.",
        sources: [SOURCES.medicaidManagedCareAppeal, SOURCES.medicaidFairHearing],
        deadline: (d) => ({ date: addDays(d, 60), label: "Appeal to your Medicaid plan by", basis: "60 days from the date on the notice, for Medicaid managed care plans (42 CFR 438.402)." }),
      };
    default:
      return { summary: "Your denial notice explains how to appeal and gives the deadline. Appeal as soon as you can.", sources: [] };
  }
}

export const denial01: Rule = {
  id: "DENIAL-01",
  version: "1.0.0",
  title: "A claim was denied: appeal rights",
  run({ case: c }) {
    const findings: Finding[] = [];
    const deniedEobs = eobDocuments(c).filter((d) => d.eob!.denied);
    if (!hasInsurance(c.answers) || (c.answers.claimDenied !== "yes" && deniedEobs.length === 0)) return findings;
    const plan = appealPlan(c.answers.coverage);
    const noticeDate = c.answers.denialDate ?? deniedEobs.map((d) => d.eob!.statementDate ?? d.header.statementDate).filter((d): d is string => Boolean(d)).sort()[0];
    const deadline = noticeDate && plan.deadline ? plan.deadline(noticeDate) : undefined;
    findings.push(
      makeFinding(
        {
          ruleId: "DENIAL-01",
          ruleVersion: "1.0.0",
          title: "Your coverage denied all or part of a claim. You can appeal",
          summary: plan.summary,
          why: "Denials are sometimes reversed on appeal, for example when a code was wrong or a form was missing. Ask your provider's office for help: they can send records or fix the claim. Keep copies of everything you send.",
          confidence: "your_rights",
          confidenceReason: noticeDate
            ? "Your denial notice is the best guide. Plans can give you more time than the minimum."
            : "Add the date on your denial notice to see your deadline. Plans can give you more time than the minimum.",
          evidence: deniedEobs.map((d) => ({ docId: d.id, lineIds: [] })),
          impactExplanation: "Not counted as savings. If the appeal works, your plan pays its share.",
          sources: plan.sources,
          nextSteps: [{ kind: "letter", template: "insurance-appeal", label: "Write the appeal" }],
          deadline,
        },
        "denial",
      ),
    );
    return findings;
  },
};
