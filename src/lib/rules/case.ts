/**
 * Facts about a case that many rules share: the person's coverage, what each
 * bill asks them to pay, which EOB goes with which bill, and key dates.
 */
import type { CaseDocument, Eob } from "@/lib/model";
import type { Cents } from "@/lib/money";
import { STATE_NAMES } from "@/lib/states/names";
import type { Citation } from "@/lib/states/schema";
import { billSetting } from "./setting";
import type { Answers, CheckCase, RuleData, Source } from "./types";
import { billDocuments, charges } from "./util";

export function hasPrivateInsurance(a: Answers): boolean {
  return a.coverage === "employer_or_marketplace";
}

export function hasInsurance(a: Answers): boolean {
  return a.coverage !== undefined && a.coverage !== "none" && a.coverage !== "not_sure";
}

export function hasMedicare(a: Answers): boolean {
  return a.coverage === "original_medicare" || a.coverage === "medicare_advantage" || a.coverage === "dual";
}

/** What the bill asks the person to pay: the amount due, or the per-line balances added up. */
export function amountDue(doc: CaseDocument): Cents | undefined {
  const stated = doc.header.totals.amountDueCents;
  if (stated !== undefined) return stated;
  const withBalance = doc.lines.filter((l) => l.patientBalanceCents !== undefined);
  if (withBalance.length > 0) return withBalance.reduce((sum, l) => sum + (l.patientBalanceCents ?? 0), 0);
  return undefined;
}

/** Total charges on the bill: the stated total, or the charge lines added up. */
export function billedCharges(doc: CaseDocument): Cents {
  return doc.header.totals.chargesCents ?? charges(doc).reduce((sum, l) => sum + l.amountCents, 0);
}

/** True when the bill shows any sign it went to insurance: a plan name, an insurance payment or a mention of a claim. */
export function showsInsurance(doc: CaseDocument): boolean {
  if (doc.header.mentionsInsurance || doc.header.insurerName) return true;
  if ((doc.header.totals.insurancePaymentsCents ?? 0) !== 0) return true;
  return doc.lines.some(
    (l) => (l.insurancePaidCents ?? 0) !== 0 || (l.kind === "payment" && /\b(insurance|ins|plan|medicare|medicaid|payer)\b/i.test(l.description)),
  );
}

export function isHospitalBill(doc: CaseDocument): boolean {
  const setting = billSetting(doc);
  return setting === "inpatient" || setting === "outpatient_hospital";
}

/** The hospital the person picked is listed by CMS as a voluntary nonprofit hospital. */
export function isNonprofitHospital(data: RuleData): boolean {
  return data.hospital?.ownership === "np";
}

/** The first bill's date: what the person told us, or else the earliest statement date on the bills. */
export function firstBill(c: CheckCase): { date: string; fromAnswer: boolean } | undefined {
  if (c.answers.firstBillDate) return { date: c.answers.firstBillDate, fromAnswer: true };
  const dates = billDocuments(c.documents)
    .map((d) => d.header.statementDate)
    .filter((d): d is string => Boolean(d))
    .sort();
  return dates[0] ? { date: dates[0], fromAnswer: false } : undefined;
}

/** The earliest date of service we can find on a bill. */
export function firstServiceDate(doc: CaseDocument): string | undefined {
  const dates = [
    doc.header.admissionDate,
    doc.header.serviceFromDate,
    ...doc.lines.filter((l) => l.kind === "charge").map((l) => l.date),
  ].filter((d): d is string => Boolean(d));
  return dates.sort()[0];
}

// Words too common in provider names to tell two names apart.
const GENERIC_NAME_WORDS = new Set([
  "THE", "AND", "OF", "INC", "LLC", "LLP", "PLLC", "CORP", "CO", "MEDICAL", "CENTER", "CENTRE", "HOSPITAL", "HOSPITALS", "HEALTH",
  "HEALTHCARE", "CARE", "SYSTEM", "SYSTEMS", "GROUP", "CLINIC", "CLINICS", "PHYSICIANS", "PHYSICIAN", "SERVICES", "SERVICE",
  "ASSOCIATES", "REGIONAL", "COMMUNITY", "GENERAL", "MEMORIAL", "UNIVERSITY", "PARTNERS", "NETWORK", "PC", "PA", "MD",
]);

function nameWords(name: string): Set<string> {
  return new Set(
    name
      .toUpperCase()
      .replace(/[^A-Z0-9 ]+/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !GENERIC_NAME_WORDS.has(w)),
  );
}

/** Whether two provider names look like the same provider: true, false, or undefined when we can't tell. */
export function sameProvider(a?: string, b?: string): boolean | undefined {
  if (!a || !b) return undefined;
  const wa = nameWords(a);
  const wb = nameWords(b);
  if (wa.size === 0 || wb.size === 0) return undefined;
  const shared = [...wa].filter((w) => wb.has(w)).length;
  return shared / Math.min(wa.size, wb.size) >= 0.5;
}

export function eobDocuments(c: CheckCase): CaseDocument[] {
  return c.documents.filter((d) => d.kind === "eob" && d.eob);
}

/** What an EOB says the person owes: its total, or its lines added up. */
export function eobYouOwe(eob: Eob): Cents | undefined {
  if (eob.totals.patientResponsibilityCents !== undefined) return eob.totals.patientResponsibilityCents;
  const lines = eob.lines.filter((l) => l.patientResponsibilityCents !== undefined);
  return lines.length > 0 ? lines.reduce((sum, l) => sum + (l.patientResponsibilityCents ?? 0), 0) : undefined;
}

export type EobSummary = {
  youOweCents: Cents;
  network: "in" | "out" | "unknown";
  denied: boolean;
  docIds: string[];
  /** The EOBs list every date of service on the bill (or there are no dates to compare). */
  coversBill: boolean;
  /** The person typed the amount instead of adding the EOB. */
  fromAnswer: boolean;
  /** The EOB's date, for appeal deadlines. */
  date?: string;
};

/**
 * Finds the EOB information for a bill: EOBs whose provider matches the bill's,
 * or, when there's only one bill, EOBs that don't name a different provider.
 */
export function eobForBill(c: CheckCase, bill: CaseDocument): EobSummary | undefined {
  const bills = billDocuments(c.documents);
  const eobs = eobDocuments(c);
  if (eobs.length === 0) {
    if (c.answers.eobYouOweCents !== undefined && bills.length === 1) {
      return { youOweCents: c.answers.eobYouOweCents, network: "unknown", denied: false, docIds: [], coversBill: true, fromAnswer: true };
    }
    return undefined;
  }
  let matched = eobs.filter((e) => sameProvider(bill.header.provider, e.eob!.providerName) === true);
  if (matched.length === 0 && bills.length === 1) matched = eobs.filter((e) => sameProvider(bill.header.provider, e.eob!.providerName) !== false);
  if (matched.length === 0) return undefined;
  let youOwe = 0;
  for (const e of matched) {
    const owe = eobYouOwe(e.eob!);
    if (owe === undefined) return undefined;
    youOwe += owe;
  }
  const networks = new Set(matched.map((e) => e.eob!.networkStatus));
  const eobDates = new Set(matched.flatMap((e) => e.eob!.lines.map((l) => l.date)).filter((d): d is string => Boolean(d)));
  const billDates = new Set(charges(bill).map((l) => l.date).filter((d): d is string => Boolean(d)));
  const dates = matched
    .map((e) => e.eob!.statementDate ?? e.header.statementDate)
    .filter((d): d is string => Boolean(d))
    .sort();
  return {
    youOweCents: youOwe,
    network: networks.size === 1 ? [...networks][0]! : "unknown",
    denied: matched.some((e) => e.eob!.denied === true),
    docIds: matched.map((e) => e.id),
    coversBill: eobDates.size === 0 || billDates.size === 0 || [...billDates].every((d) => eobDates.has(d)),
    fromAnswer: false,
    date: dates[0],
  };
}

/** Network status from the EOB if it says, or else from what the person told us. */
export function networkStatus(a: Answers, eob?: Pick<EobSummary, "network">): "in" | "out" | "unknown" {
  if (eob && eob.network !== "unknown") return eob.network;
  if (a.providerInNetwork === "yes") return "in";
  if (a.providerInNetwork === "no") return "out";
  return "unknown";
}

/** "Ohio", or "your state" when we don't know. */
export function stateName(data: RuleData): string {
  const code = data.state?.code;
  return data.state?.data?.name ?? (code && code in STATE_NAMES ? STATE_NAMES[code as keyof typeof STATE_NAMES] : "your state");
}

/** State citations, used as finding sources. */
export function stateSources(citations: Citation[]): Source[] {
  return citations.map((c) => ({ title: c.title, url: c.url, checked: c.checked }));
}
