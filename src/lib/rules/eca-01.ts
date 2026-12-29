/**
 * ECA-01: a nonprofit hospital's debt reported to a credit bureau within 120
 * days of the first bill after discharge. Credit reporting is an
 * "extraordinary collection action" that must wait at least 120 days and
 * follow a notice about financial assistance (26 CFR 1.501(r)-6).
 */
import { addDays, formatLongDate } from "@/lib/dates";
import { firstBill, isNonprofitHospital } from "./case";
import { hospitalBillsDue } from "./fap";
import { SOURCES } from "./sources";
import type { Finding, Rule } from "./types";
import { makeFinding } from "./util";

export const ECA_WAIT_DAYS = 120;

export const eca01: Rule = {
  id: "ECA-01",
  version: "1.0.0",
  title: "Collection action too early",
  run({ case: c, data, today }) {
    const findings: Finding[] = [];
    if (!isNonprofitHospital(data) || c.answers.onCreditReport !== "yes") return findings;
    const first = firstBill(c);
    if (!first?.fromAnswer) return findings;
    const earliest = addDays(first.date, ECA_WAIT_DAYS);
    if (today >= earliest) return findings;
    const bills = hospitalBillsDue(c);
    findings.push(
      makeFinding(
        {
          ruleId: "ECA-01",
          ruleVersion: "1.0.0",
          title: "Reported to a credit bureau too early",
          summary: `You told us your first bill came on ${formatLongDate(first.date)} and this debt is already on your credit report. That's less than 120 days.`,
          why: `A nonprofit hospital, or a collector working for it, can't report you to a credit bureau, sue you or take other serious collection actions until at least 120 days after the first bill, and must tell you about financial assistance first. The earliest date here would be ${formatLongDate(earliest)}.`,
          confidence: "your_rights",
          confidenceReason: "This assumes the date you gave is the first bill after your care and that the hospital is a tax-exempt nonprofit. Different rules apply if you already applied for help and were turned down.",
          evidence: bills.map((b) => ({ docId: b.id, lineIds: [] })),
          impactExplanation: "Not counted as savings.",
          sources: [SOURCES.fapCollections],
          nextSteps: [
            { kind: "letter", template: "credit-report-dispute", label: "Dispute the credit report" },
            { kind: "letter", template: "hold-collections", label: "Ask them to stop collections" },
          ],
        },
        "too-early",
      ),
    );
    return findings;
  },
};
