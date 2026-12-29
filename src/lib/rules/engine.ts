/**
 * Runs every rule over a case and adds up possible savings without counting
 * the same dollars twice.
 */
import { todayLocal } from "@/lib/dates";
import type { CaseDocument } from "@/lib/model";
import type { Cents } from "@/lib/money";
import { agb01 } from "./agb-01";
import { amb01 } from "./amb-01";
import { code01 } from "./code-01";
import { cr01 } from "./cr-01";
import { date01 } from "./date-01";
import { denial01 } from "./denial-01";
import { dup01 } from "./dup-01";
import { eca01 } from "./eca-01";
import { eca02 } from "./eca-02";
import { eob01 } from "./eob-01";
import { eob02 } from "./eob-02";
import { fac01 } from "./fac-01";
import { fap01 } from "./fap-01";
import { fap02 } from "./fap-02";
import { fap03 } from "./fap-03";
import { fap04 } from "./fap-04";
import { gfe01 } from "./gfe-01";
import { gfe02 } from "./gfe-02";
import { int01 } from "./int-01";
import { item01 } from "./item-01";
import { math01 } from "./math-01";
import { mcd01 } from "./mcd-01";
import { mcr01 } from "./mcr-01";
import { mcr02 } from "./mcr-02";
import { ncci01 } from "./ncci-01";
import { nsa01 } from "./nsa-01";
import { nsa02 } from "./nsa-02";
import { nsa03 } from "./nsa-03";
import { pay01 } from "./pay-01";
import { price01 } from "./price-01";
import { price02 } from "./price-02";
import { room01 } from "./room-01";
import { sol01 } from "./sol-01";
import type { CheckCase, Finding, Rule, RuleData } from "./types";
import { billDocuments, CONFIDENCE_ORDER } from "./util";
import { units01 } from "./units-01";

export const RULES: Rule[] = [
  // Billing mistakes.
  dup01, units01, ncci01, code01, date01, room01, math01, pay01, item01,
  // Coverage and payment rules.
  eob01, eob02, mcd01, mcr01, mcr02, agb01, price02, fac01, int01,
  // Rights.
  nsa01, nsa02, nsa03, amb01, gfe01, gfe02, denial01, fap01, fap02, fap03, fap04, eca01, eca02, cr01, sol01,
  // Context.
  price01,
];

export function runRules(c: CheckCase, data: RuleData, today = todayLocal()): Finding[] {
  const ctx = { case: c, data, today };
  const findings: Finding[] = [];
  for (const rule of RULES) {
    try {
      findings.push(...rule.run(ctx));
    } catch (error) {
      // One broken rule must never stop the others. Tests catch real bugs.
      if (process.env.NODE_ENV === "test") throw error;
    }
  }
  return sortFindings(findings);
}

export function totalImpact(f: Finding): Cents {
  return Object.values(f.impactByLine).reduce((s, v) => s + v, 0) + f.impactOtherCents;
}

export function sortFindings(findings: Finding[]): Finding[] {
  return [...findings].sort(
    (a, b) => CONFIDENCE_ORDER.indexOf(a.confidence) - CONFIDENCE_ORDER.indexOf(b.confidence) || totalImpact(b) - totalImpact(a),
  );
}

export type SavingsSummary = {
  likelyCents: Cents;
  worthAskingCents: Cents;
  /** True when the total was limited to what the bills ask you to pay (plus what you've paid). */
  capped: boolean;
  counts: { likely: number; worthAsking: number; rights: number; other: number };
};

/**
 * The most the person could save: what the bills ask them to pay plus what
 * they've already paid. Undefined unless every bill states its amount due.
 */
export function savingsCap(documents: CaseDocument[]): Cents | undefined {
  const bills = billDocuments(documents);
  if (bills.length === 0) return undefined;
  let total = 0;
  for (const bill of bills) {
    const due = bill.header.totals.amountDueCents;
    if (due === undefined) return undefined;
    total += Math.max(0, due) + Math.abs(bill.header.totals.patientPaymentsCents ?? 0);
  }
  return total;
}

/**
 * Adds up possible savings. Each line counts once, at its largest amount
 * (likely mistakes first), and never for more than the line's own charge.
 * Findings about the same balance count once, at the largest amount. The total
 * never goes above what the bills ask the person to pay.
 */
export function summarize(findings: Finding[], documents: CaseDocument[]): SavingsSummary {
  const lineAmount = new Map<string, Cents>();
  for (const doc of documents) for (const line of doc.lines) lineAmount.set(line.id, Math.max(0, line.amountCents));

  const best = (confidence: Finding["confidence"]) => {
    const perLine = new Map<string, Cents>();
    const scoped = new Map<string, Cents>();
    let other = 0;
    for (const f of findings) {
      if (f.confidence !== confidence) continue;
      for (const [lineId, cents] of Object.entries(f.impactByLine)) perLine.set(lineId, Math.max(perLine.get(lineId) ?? 0, cents));
      if (f.impactOtherCents > 0) {
        if (f.impactScope) scoped.set(f.impactScope, Math.max(scoped.get(f.impactScope) ?? 0, f.impactOtherCents));
        else other += f.impactOtherCents;
      }
    }
    return { perLine, scoped, other };
  };

  const likely = best("likely_mistake");
  const worth = best("worth_asking");
  let likelyCents = likely.other;
  for (const cents of likely.scoped.values()) likelyCents += cents;
  for (const [lineId, cents] of likely.perLine) likelyCents += Math.min(cents, lineAmount.get(lineId) ?? cents);
  let worthAskingCents = worth.other;
  for (const [scope, cents] of worth.scoped) if (!likely.scoped.has(scope)) worthAskingCents += cents;
  for (const [lineId, cents] of worth.perLine) {
    if (likely.perLine.has(lineId)) continue;
    worthAskingCents += Math.min(cents, lineAmount.get(lineId) ?? cents);
  }

  let capped = false;
  const cap = savingsCap(documents);
  if (cap !== undefined) {
    if (likelyCents > cap) {
      likelyCents = cap;
      capped = true;
    }
    if (worthAskingCents > cap - likelyCents) {
      worthAskingCents = Math.max(0, cap - likelyCents);
      capped = true;
    }
  }

  return {
    likelyCents,
    worthAskingCents,
    capped,
    counts: {
      likely: findings.filter((f) => f.confidence === "likely_mistake").length,
      worthAsking: findings.filter((f) => f.confidence === "worth_asking").length,
      rights: findings.filter((f) => f.confidence === "your_rights").length,
      other: findings.filter((f) => f.confidence === "good_to_know" || f.confidence === "next_step").length,
    },
  };
}
