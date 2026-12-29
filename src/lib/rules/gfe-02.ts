/**
 * GFE-02: uninsured or self-pay care scheduled at least 3 business days ahead,
 * with no Good Faith Estimate (45 CFR 149.610).
 */
import { amountDue } from "./case";
import { SOURCES } from "./sources";
import type { Finding, Rule } from "./types";
import { billDocuments, makeFinding } from "./util";

export const gfe02: Rule = {
  id: "GFE-02",
  version: "1.0.0",
  title: "No Good Faith Estimate for scheduled care",
  run({ case: c }) {
    const findings: Finding[] = [];
    const a = c.answers;
    if (a.coverage !== "none" || a.gotGoodFaithEstimate !== "no" || a.scheduledAhead !== "yes" || a.emergency === "yes") return findings;
    const bills = billDocuments(c.documents).filter((b) => (amountDue(b) ?? 1) > 0);
    if (bills.length === 0) return findings;
    findings.push(
      makeFinding(
        {
          ruleId: "GFE-02",
          ruleVersion: "1.0.0",
          title: "You should have gotten a Good Faith Estimate",
          summary: "You told us this care was scheduled at least 3 business days ahead, and you didn't get a Good Faith Estimate.",
          why: "Providers must give uninsured and self-pay patients a written estimate when care is scheduled at least 3 business days ahead, or when you ask for one. Ask the provider why you didn't get one. You can also tell the No Surprises Help Desk at 1-800-985-3059.",
          confidence: "worth_asking",
          confidenceReason: "This is based on what you told us. The rule doesn't apply to emergency care.",
          evidence: bills.map((b) => ({ docId: b.id, lineIds: [] })),
          impactExplanation: "We can't know what the estimate would have said.",
          sources: [SOURCES.gfeRule, SOURCES.nsaHelpDesk],
          nextSteps: [{ kind: "call", script: "no-surprises-help-desk", label: "Call the No Surprises Help Desk" }],
        },
        "no-estimate",
      ),
    );
    return findings;
  },
};
