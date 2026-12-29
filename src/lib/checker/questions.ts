/**
 * The quick questions (C.4 step 4): which ones to show, given the documents and
 * the answers so far. Only questions that can change a result appear, and
 * answers to questions that are no longer shown are dropped before checking.
 */
import type { CaseDocument } from "@/lib/model";
import { eobDocuments, hasInsurance, isHospitalBill } from "@/lib/rules/case";
import { billSetting } from "@/lib/rules/setting";
import type { Answers, Coverage } from "@/lib/rules/types";
import { billDocuments } from "@/lib/rules/util";

export type QuestionId =
  | "coverage"
  | "qmb"
  | "providerInNetwork"
  | "facilityInNetwork"
  | "eobYouOwe"
  | "claimDenied"
  | "denialDate"
  | "emergency"
  | "gotGoodFaithEstimate"
  | "goodFaithEstimate"
  | "scheduledAhead"
  | "zip"
  | "hospital"
  | "firstBillDate"
  | "paymentsMade"
  | "inCollections"
  | "onCreditReport"
  | "lastPaymentDate"
  | "householdSize"
  | "annualIncome"
  | "assistance"
  | "cashPrices";

/** The answer each question fills in. */
export const ANSWER_FOR: Record<QuestionId, keyof Answers> = {
  coverage: "coverage",
  qmb: "qmb",
  providerInNetwork: "providerInNetwork",
  facilityInNetwork: "facilityInNetwork",
  eobYouOwe: "eobYouOweCents",
  claimDenied: "claimDenied",
  denialDate: "denialDate",
  emergency: "emergency",
  gotGoodFaithEstimate: "gotGoodFaithEstimate",
  goodFaithEstimate: "goodFaithEstimateCents",
  scheduledAhead: "scheduledAhead",
  zip: "zip",
  hospital: "hospital",
  firstBillDate: "firstBillDate",
  paymentsMade: "paymentsMadeCents",
  inCollections: "inCollections",
  onCreditReport: "onCreditReport",
  lastPaymentDate: "lastPaymentDate",
  householdSize: "householdSize",
  annualIncome: "annualIncomeCents",
  assistance: "assistance",
  cashPrices: "cashPrices",
};

export const COVERAGE_OPTIONS: { value: Coverage; label: string }[] = [
  { value: "none", label: "No insurance, or I paid without using it" },
  { value: "employer_or_marketplace", label: "A plan from a job, or one I bought myself" },
  { value: "original_medicare", label: "Original Medicare" },
  { value: "medicare_advantage", label: "A Medicare Advantage plan" },
  { value: "medicaid", label: "Medicaid" },
  { value: "dual", label: "Both Medicare and Medicaid" },
  { value: "other", label: "Other (TRICARE, VA or Indian Health Service)" },
  { value: "not_sure", label: "Not sure" },
];

const ALWAYS: QuestionId[] = ["coverage", "emergency", "zip", "firstBillDate", "paymentsMade", "inCollections", "onCreditReport", "householdSize", "annualIncome"];

export function visibleQuestions(documents: CaseDocument[], a: Answers): Set<QuestionId> {
  const q = new Set<QuestionId>(ALWAYS);
  const bills = billDocuments(documents);
  const insured = hasInsurance(a);
  const medicare = a.coverage === "original_medicare" || a.coverage === "medicare_advantage" || a.coverage === "dual";
  if (medicare) q.add("qmb");
  if (a.coverage === "employer_or_marketplace" || a.coverage === "medicare_advantage" || a.coverage === "other") q.add("providerInNetwork");
  if (a.coverage === "employer_or_marketplace" && bills.some((b) => billSetting(b) === "professional")) q.add("facilityInNetwork");
  if (insured && eobDocuments({ documents, answers: a }).length === 0) q.add("eobYouOwe");
  if (insured) q.add("claimDenied");
  if (insured && a.claimDenied === "yes") q.add("denialDate");
  if (a.coverage === "none") {
    q.add("gotGoodFaithEstimate");
    if (a.gotGoodFaithEstimate === "yes") q.add("goodFaithEstimate");
    if (a.gotGoodFaithEstimate === "no") q.add("scheduledAhead");
  }
  if (bills.some(isHospitalBill)) {
    q.add("hospital");
    q.add("assistance");
  }
  if (a.inCollections === "yes" || a.onCreditReport === "yes") q.add("lastPaymentDate");
  const selfPay = a.coverage === undefined || a.coverage === "none" || a.coverage === "not_sure";
  if (selfPay && bills.some((b) => b.lines.some((l) => l.kind === "charge" && l.amountCents > 0))) q.add("cashPrices");
  return q;
}

/** Keeps only answers to questions that are still shown (repeating until nothing changes). */
export function pruneAnswers(documents: CaseDocument[], answers: Answers): Answers {
  let current: Answers = { ...answers };
  for (let pass = 0; pass < 5; pass += 1) {
    const visible = visibleQuestions(documents, current);
    const keep = new Set([...visible].map((id) => ANSWER_FOR[id]));
    const next = Object.fromEntries(Object.entries(current).filter(([key]) => keep.has(key as keyof Answers))) as Answers;
    if (Object.keys(next).length === Object.keys(current).length) return next;
    current = next;
  }
  return current;
}
