/**
 * Shared pieces of the nonprofit hospital financial assistance rules (FAP-01 to
 * FAP-04, AGB-01, ECA-01, ECA-02). Tax-exempt hospitals must follow the IRS
 * rules in 26 CFR 1.501(r). CMS lists a hospital's ownership; "voluntary
 * nonprofit" hospitals are the ones these rules usually cover.
 */
import { formatUSD } from "@/lib/money";
import { amountDue, isHospitalBill } from "./case";
import { percentOfPoverty, povertyGuideline } from "./poverty";
import type { CheckCase, NextStep, RuleData } from "./types";
import { billDocuments } from "./util";

export const FAP_STEPS: NextStep[] = [
  { kind: "letter", template: "financial-assistance", label: "Write the cover letter" },
  { kind: "info", label: "Check if you may qualify", href: "/tools/financial-help" },
];

/** Hospital bills that still ask for money. */
export function hospitalBillsDue(c: CheckCase) {
  return billDocuments(c.documents).filter((b) => isHospitalBill(b) && (amountDue(b) ?? 0) > 0);
}

/** The household's income as a percent of the poverty guideline, when we have what we need. */
export function householdPoverty(c: CheckCase, data: RuleData): { percent: number; guidelineDollars: number; size: number; year: number } | undefined {
  const { householdSize, annualIncomeCents } = c.answers;
  if (!data.poverty || !householdSize || annualIncomeCents === undefined) return undefined;
  const state = data.state?.code;
  const percent = percentOfPoverty(data.poverty, householdSize, annualIncomeCents, state);
  const guidelineDollars = povertyGuideline(data.poverty, householdSize, state);
  if (percent === undefined || guidelineDollars === undefined) return undefined;
  return { percent, guidelineDollars, size: householdSize, year: data.poverty.year };
}

export function guidelineText(p: { guidelineDollars: number; size: number; year: number }): string {
  return `${formatUSD(p.guidelineDollars * 100).replace(/\.00$/, "")} a year for a household of ${p.size} in ${p.year}`;
}
