/**
 * CR-01: medical debt on a credit report that the credit bureaus' own policy,
 * or state law, says shouldn't be there. The three nationwide bureaus don't
 * report paid medical collections, medical collections under $500, or ones
 * less than a year old. The 2025 federal rule that would have gone further was
 * vacated by a court in July 2025.
 */
import { daysBetween } from "@/lib/dates";
import { amountDue, firstServiceDate, stateName, stateSources } from "./case";
import { SOURCES } from "./sources";
import type { CheckCase, Finding, Rule, RuleData } from "./types";
import { billDocuments, makeFinding, money } from "./util";

export const BUREAU_MIN_CENTS = 50_000;

/** Why a medical debt may not belong on a credit report: the bureaus' policy and state law. */
export function creditReportReasons(c: CheckCase, data: RuleData, today: string) {
  const bills = billDocuments(c.documents);
  const dues = bills.map(amountDue);
  const due = dues.length > 0 && dues.every((d) => d !== undefined) ? dues.reduce<number>((s, d) => s + (d ?? 0), 0) : undefined;
  const service = bills.map(firstServiceDate).filter((d): d is string => Boolean(d)).sort()[0];
  const reasons: string[] = [];
  if (due !== undefined && due <= 0) reasons.push("The bill shows nothing left to pay, and the bureaus say paid medical debt doesn't appear on credit reports.");
  else if (due !== undefined && due < BUREAU_MIN_CENTS) reasons.push(`The bill is for ${money(due)}, and the bureaus say medical collections under $500 don't appear on credit reports.`);
  if (service && daysBetween(service, today) < 365) reasons.push("The care was less than a year ago, and the bureaus say they wait a year before medical debt can appear.");
  const law = data.state?.data?.medicalDebt.creditReporting;
  const stateLaw = Boolean(law && (law.status === "banned" || law.status === "limited"));
  if (law && stateLaw) reasons.push(`${stateName(data)} law ${law.status === "banned" ? "bans" : "limits"} reporting medical debt: ${law.summary}`);
  return { reasons, stateLaw, law };
}

export const cr01: Rule = {
  id: "CR-01",
  version: "1.0.0",
  title: "Medical debt on a credit report",
  run({ case: c, data, today }) {
    const findings: Finding[] = [];
    if (c.answers.onCreditReport !== "yes") return findings;
    const bills = billDocuments(c.documents);
    if (bills.length === 0) return findings;
    const { reasons, stateLaw, law } = creditReportReasons(c, data, today);
    const strong = reasons.length > 0;
    findings.push(
      makeFinding(
        {
          ruleId: "CR-01",
          ruleVersion: "1.0.0",
          dataVersions: law ? [`states ${data.versions.states ?? ""}`.trim()] : [],
          title: strong ? "This medical debt may not belong on your credit report" : "Medical debt on your credit report",
          summary: strong ? reasons.join(" ") : "You told us this bill is on your credit report.",
          why: `The three national credit bureaus (Equifax, Experian and TransUnion) say they don't include paid medical debt, medical collections under $500, or medical debt less than a year old. You can dispute anything that's wrong with each bureau. A 2025 federal rule that would have removed more medical debt was struck down by a court.${
            stateLaw
              ? " In October 2025 the federal Consumer Financial Protection Bureau said it believes federal law overrides state laws like this one. That view isn't binding and courts will decide, so mention the state law when you dispute."
              : ""
          }`,
          confidence: strong ? "your_rights" : "good_to_know",
          confidenceReason: "Check your free credit reports to see exactly what's listed and when it was added.",
          evidence: bills.map((b) => ({ docId: b.id, lineIds: [] })),
          impactExplanation: "Not counted as savings.",
          sources: [SOURCES.creditBureauPolicy, SOURCES.medicalDebtRuleVacated, ...(stateLaw && law ? [SOURCES.fcraPreemption2025, ...stateSources(law.citations)] : [])],
          nextSteps: [{ kind: "letter", template: "credit-report-dispute", label: "Dispute the credit report" }],
        },
        "credit-report",
      ),
    );
    return findings;
  },
};
