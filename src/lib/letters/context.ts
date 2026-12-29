/**
 * Values for letters and scripts, worked out from a checked bill: provider,
 * account, dates, amounts, findings and facts for each kind of letter. The
 * person's own name and address are never taken from the bill; they type them.
 */
import { formatLongDate, todayLocal } from "@/lib/dates";
import type { CaseDocument } from "@/lib/model";
import { formatUSD } from "@/lib/money";
import { amountDue, billedCharges, eobDocuments, eobForBill, firstBill } from "@/lib/rules/case";
import { ancillaryKind } from "@/lib/rules/codes";
import { creditReportReasons } from "@/lib/rules/cr-01";
import { summarize, totalImpact } from "@/lib/rules/engine";
import { fairPriceRows } from "@/lib/rules/price-01";
import type { Answers, Finding, RuleData } from "@/lib/rules/types";
import { billDocuments, charges, lineName } from "@/lib/rules/util";
import type { TemplateVars } from "./template";

export type LetterCase = {
  documents: CaseDocument[];
  findings: Finding[];
  answers: Answers;
  data: RuleData;
  today?: string;
};

const ACTIONABLE = new Set(["likely_mistake", "worth_asking"]);

function serviceDates(bill: CaseDocument): string | undefined {
  const h = bill.header;
  const from = h.admissionDate ?? h.serviceFromDate;
  const to = h.dischargeDate ?? h.serviceToDate;
  const lineDates = bill.lines.map((l) => l.date).filter((d): d is string => Boolean(d)).sort();
  const first = from ?? lineDates[0];
  const last = to ?? lineDates[lineDates.length - 1];
  if (!first) return undefined;
  return last && last !== first ? `${formatLongDate(first)} to ${formatLongDate(last)}` : formatLongDate(first);
}

/** The bill a letter is about: the one most findings point to, or the first bill. */
export function mainBill(c: LetterCase): CaseDocument | undefined {
  const bills = billDocuments(c.documents);
  const votes = new Map<string, number>();
  for (const f of c.findings) for (const e of f.evidence) votes.set(e.docId, (votes.get(e.docId) ?? 0) + 1);
  return [...bills].sort((a, b) => (votes.get(b.id) ?? 0) - (votes.get(a.id) ?? 0))[0];
}

export function caseValues(c: LetterCase): TemplateVars {
  const today = c.today ?? todayLocal();
  const bill = mainBill(c);
  const lines = new Map(c.documents.flatMap((d) => d.lines.map((l) => [l.id, l] as const)));
  const has = (ruleId: string) => c.findings.some((f) => f.ruleId === ruleId);
  const actionable = c.findings.filter((f) => ACTIONABLE.has(f.confidence));
  const savings = summarize(c.findings, c.documents);
  const eob = bill ? eobForBill({ documents: c.documents, answers: c.answers }, bill) : undefined;
  const eobDoc = eobDocuments({ documents: c.documents, answers: c.answers })[0]?.eob;
  const due = bill ? amountDue(bill) : undefined;
  const billed = bill ? billedCharges(bill) : undefined;
  const estimate = c.answers.goodFaithEstimateCents;
  const first = firstBill({ documents: c.documents, answers: c.answers });
  const gfe = c.findings.find((f) => f.ruleId === "GFE-01");
  const prices = fairPriceRows({ case: { documents: c.documents, answers: c.answers }, data: c.data }).filter((p) => p.chargedCents > p.medicareCents);
  const cash = bill
    ? charges(bill)
        .map((l) => ({ l, cash: c.answers.cashPrices?.[l.id] }))
        .filter((x): x is { l: (typeof x)["l"]; cash: number } => x.cash !== undefined && x.cash < x.l.amountCents)
        .map(({ l, cash: price }) => ({ name: lineName(l), billed: formatUSD(l.amountCents), cash: formatUSD(price) }))
    : [];
  const credit = c.answers.onCreditReport === "yes" ? creditReportReasons({ documents: c.documents, answers: c.answers }, c.data, today).reasons : [];

  return {
    today: formatLongDate(today),
    providerName: bill?.header.provider ?? eobDoc?.providerName,
    recipientName: bill?.header.provider,
    accountNumber: bill?.header.accountNumber,
    serviceDates: bill ? serviceDates(bill) : undefined,
    amountDue: due !== undefined && due > 0 ? formatUSD(due) : undefined,
    insurerName: eobDoc?.insurerName ?? bill?.header.insurerName,
    claimNumber: eobDoc?.claimNumber,
    denialDate: c.answers.denialDate ? formatLongDate(c.answers.denialDate) : eobDoc?.statementDate ? formatLongDate(eobDoc.statementDate) : undefined,
    eobOwe: eob ? formatUSD(eob.youOweCents) : undefined,
    findings: actionable.map((f) => {
      const ids = f.evidence.flatMap((e) => e.lineIds);
      const shown = ids
        .map((id) => lines.get(id))
        .filter((l): l is NonNullable<typeof l> => Boolean(l))
        .map((l) => `${l.date ? `${formatLongDate(l.date)}, ` : ""}${lineName(l)}, ${formatUSD(l.amountCents)}`);
      const impact = totalImpact(f);
      return { title: f.title, summary: f.summary, charges: shown.join("; "), amount: impact > 0 ? formatUSD(impact) : "" };
    }),
    total: savings.likelyCents + savings.worthAskingCents > 0 ? formatUSD(savings.likelyCents + savings.worthAskingCents) : undefined,
    nsaEmergency: has("NSA-01"),
    nsaFacility: has("NSA-02"),
    ancillary: Boolean(bill && charges(bill).some((l) => ancillaryKind(l))),
    nsaAir: has("NSA-03"),
    medicaid: has("MCD-01"),
    qmb: has("MCR-02"),
    nonprofit: c.data.hospital?.ownership === "np",
    applying: c.answers.assistance === "pending",
    disputing: actionable.length > 0,
    collector: c.answers.inCollections === "yes",
    estimate: estimate !== undefined ? formatUSD(estimate) : undefined,
    billed: billed !== undefined && billed > 0 ? formatUSD(billed) : undefined,
    over: estimate !== undefined && billed !== undefined && billed > estimate ? formatUSD(billed - estimate) : undefined,
    firstBillDate: first ? formatLongDate(first.date) : undefined,
    deadline: gfe?.deadline ? formatLongDate(gfe.deadline.date) : undefined,
    medicareTotal: prices.length ? formatUSD(prices.reduce((s, p) => s + p.medicareCents, 0)) : undefined,
    chargedTotal: prices.length ? formatUSD(prices.reduce((s, p) => s + p.chargedCents, 0)) : undefined,
    cashPrices: cash,
    creditReasons: credit.map((item) => ({ item })),
    householdSize: c.answers.householdSize,
  };
}
