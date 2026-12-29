/**
 * The facts sent for a Claude summary: what the rules found and the bill's
 * totals. Never images, the person's details, account numbers or answers.
 */
import type { CaseDocument } from "@/lib/model";
import { DOCUMENT_KIND_LABELS } from "@/lib/model/constants";
import { CONFIDENCE_LABELS, type Finding } from "@/lib/rules/types";
import type { SummaryRequest } from "./requests";

const ORDER = ["likely_mistake", "worth_asking", "your_rights", "next_step", "good_to_know"] as const;

export function summaryFacts(documents: CaseDocument[], findings: Finding[], savings: { likelyCents: number; worthAskingCents: number }): SummaryRequest {
  const bills = documents.filter((d) => d.kind !== "eob");
  const main = bills[0] ?? documents[0];
  const from = main?.header.serviceFromDate ?? main?.header.admissionDate;
  const to = main?.header.serviceToDate ?? main?.header.dischargeDate;
  const sorted = [...findings].sort((a, b) => ORDER.indexOf(a.confidence) - ORDER.indexOf(b.confidence));
  return {
    provider: main?.header.provider?.slice(0, 300),
    documentKinds: [...new Set(documents.map((d) => DOCUMENT_KIND_LABELS[d.kind]))].slice(0, 10),
    serviceDates: from ? (to && to !== from ? `${from} to ${to}` : from) : undefined,
    totals: { chargesCents: main?.header.totals.chargesCents, amountDueCents: main?.header.totals.amountDueCents },
    findings: sorted.slice(0, 40).map((f) => {
      const amount = Object.values(f.impactByLine).reduce((s, c) => s + c, 0) + f.impactOtherCents;
      return {
        title: f.title.slice(0, 300),
        confidence: CONFIDENCE_LABELS[f.confidence],
        amountCents: amount > 0 ? amount : undefined,
        nextStep: f.nextSteps[0]?.label.slice(0, 300),
      };
    }),
    possibleSavingsCents: savings.likelyCents + savings.worthAskingCents,
  };
}
