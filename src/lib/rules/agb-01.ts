/**
 * AGB-01: someone approved for financial assistance at a nonprofit hospital is
 * billed the full charges. They can't be charged more than the "amounts
 * generally billed" to insured patients for emergency and other medically
 * necessary care (26 CFR 1.501(r)-5).
 */
import { ROUNDING_TOLERANCE_CENTS } from "@/lib/checks/totals";
import { amountDue, billedCharges, isNonprofitHospital } from "./case";
import { hospitalBillsDue } from "./fap";
import { SOURCES } from "./sources";
import type { Finding, Rule } from "./types";
import { BILLING_CALL, makeFinding, money } from "./util";

export const agb01: Rule = {
  id: "AGB-01",
  version: "1.0.0",
  title: "Approved for assistance but billed full charges",
  run({ case: c, data }) {
    const findings: Finding[] = [];
    if (!isNonprofitHospital(data) || c.answers.assistance !== "approved") return findings;
    for (const bill of hospitalBillsDue(c)) {
      const due = amountDue(bill)!;
      const charges = billedCharges(bill);
      const discounted = (bill.header.totals.adjustmentsCents ?? 0) !== 0 || bill.lines.some((l) => l.kind === "adjustment");
      if (discounted || charges <= 0 || due < charges - ROUNDING_TOLERANCE_CENTS) continue;
      findings.push(
        makeFinding(
          {
            ruleId: "AGB-01",
            ruleVersion: "1.0.0",
            title: "Approved for financial help, but billed the full price",
            summary: `You told us you were approved for financial assistance, but this bill asks for the full charges of ${money(due)} with no discount.`,
            why: "A nonprofit hospital can't charge someone who qualifies for financial assistance more than the amounts it generally bills people with insurance for emergency and other medically necessary care. Ask the hospital to apply your approval to this bill.",
            confidence: "likely_mistake",
            confidenceReason: "Your approval may not cover this visit, or the discount may not be posted yet. Ask the hospital to check.",
            evidence: [{ docId: bill.id, lineIds: [] }],
            impactExplanation:
              "We can't work out the exact amount. The hospital's policy lists its \"amounts generally billed\" percentage, which sets the most it can charge you.",
            sources: [SOURCES.fapAgb],
            nextSteps: [{ kind: "letter", template: "financial-assistance", label: "Write to the hospital" }, BILLING_CALL],
          },
          `${bill.id}:agb`,
        ),
      );
    }
    return findings;
  },
};
