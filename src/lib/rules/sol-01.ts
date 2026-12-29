/**
 * SOL-01: an old debt that may be past the state's time limit to sue. A debt
 * collector can't sue or threaten to sue on a time-barred debt
 * (12 CFR 1006.26(b)).
 */
import { addMonths, formatLongDate } from "@/lib/dates";
import { firstBill, stateName, stateSources } from "./case";
import { SOURCES } from "./sources";
import type { Finding, Rule } from "./types";
import { billDocuments, makeFinding } from "./util";

export const sol01: Rule = {
  id: "SOL-01",
  version: "1.0.0",
  title: "May be past the time limit to sue",
  run({ case: c, data, today }) {
    const findings: Finding[] = [];
    const a = c.answers;
    if (a.inCollections !== "yes" && a.onCreditReport !== "yes") return findings;
    const limit = data.state?.data?.medicalDebt.statuteOfLimitations;
    if (!limit?.years) return findings;
    const first = firstBill(c);
    const anchor = a.lastPaymentDate ? { date: a.lastPaymentDate, label: "your last payment" } : first ? { date: first.date, label: first.fromAnswer ? "your first bill" : "the date on this bill" } : undefined;
    if (!anchor) return findings;
    const ends = addMonths(anchor.date, limit.years * 12);
    if (today <= ends) return findings;
    const name = stateName(data);
    findings.push(
      makeFinding(
        {
          ruleId: "SOL-01",
          ruleVersion: "1.0.0",
          dataVersions: [`states ${data.versions.states ?? ""}`.trim()],
          title: "This debt may be past the time limit to sue",
          summary: `In ${name}, a creditor generally has ${limit.years} years to sue${limit.basis ? ` on ${limit.basis}` : ""}. Based on ${anchor.label} (${formatLongDate(anchor.date)}), that time may have ended on ${formatLongDate(ends)}.`,
          why: "If the time limit has passed, a debt collector can't sue you or threaten to sue to collect it. When the clock starts depends on the facts, so talk to a legal aid office before you pay or sign anything about an old debt.",
          confidence: "good_to_know",
          confidenceReason: `${limit.summary} The time limit usually starts when a payment was missed, which may be later than the date we used.`,
          evidence: billDocuments(c.documents).map((b) => ({ docId: b.id, lineIds: [] })),
          impactExplanation: "Not counted as savings.",
          sources: [SOURCES.timeBarredDebt, ...stateSources(limit.citations)],
          nextSteps: [{ kind: "letter", template: "debt-validation", label: "Ask the collector to prove the debt" }],
        },
        "time-limit",
      ),
    );
    return findings;
  },
};
