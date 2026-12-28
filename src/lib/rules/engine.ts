/**
 * Runs every rule over a case and adds up possible savings without counting
 * any line twice.
 */
import { todayLocal } from "@/lib/dates";
import type { CaseDocument } from "@/lib/model";
import type { Cents } from "@/lib/money";
import { code01 } from "./code-01";
import { date01 } from "./date-01";
import { dup01 } from "./dup-01";
import { item01 } from "./item-01";
import { math01 } from "./math-01";
import { ncci01 } from "./ncci-01";
import { pay01 } from "./pay-01";
import { price01 } from "./price-01";
import { room01 } from "./room-01";
import type { CheckCase, Finding, Rule, RuleData } from "./types";
import { CONFIDENCE_ORDER } from "./util";
import { units01 } from "./units-01";

export const RULES: Rule[] = [dup01, units01, ncci01, code01, date01, room01, math01, pay01, item01, price01];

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
  counts: { likely: number; worthAsking: number; rights: number; other: number };
};

/**
 * Adds up possible savings. Each line counts once, at its largest amount
 * (likely mistakes first), and never for more than the line's own charge.
 */
export function summarize(findings: Finding[], documents: CaseDocument[]): SavingsSummary {
  const lineAmount = new Map<string, Cents>();
  for (const doc of documents) for (const line of doc.lines) lineAmount.set(line.id, Math.max(0, line.amountCents));

  const best = (confidence: Finding["confidence"]) => {
    const perLine = new Map<string, Cents>();
    let other = 0;
    for (const f of findings) {
      if (f.confidence !== confidence) continue;
      for (const [lineId, cents] of Object.entries(f.impactByLine)) perLine.set(lineId, Math.max(perLine.get(lineId) ?? 0, cents));
      other += f.impactOtherCents;
    }
    return { perLine, other };
  };

  const likely = best("likely_mistake");
  const worth = best("worth_asking");
  let likelyCents = likely.other;
  for (const [lineId, cents] of likely.perLine) likelyCents += Math.min(cents, lineAmount.get(lineId) ?? cents);
  let worthAskingCents = worth.other;
  for (const [lineId, cents] of worth.perLine) {
    if (likely.perLine.has(lineId)) continue;
    worthAskingCents += Math.min(cents, lineAmount.get(lineId) ?? cents);
  }
  return {
    likelyCents,
    worthAskingCents,
    counts: {
      likely: findings.filter((f) => f.confidence === "likely_mistake").length,
      worthAsking: findings.filter((f) => f.confidence === "worth_asking").length,
      rights: findings.filter((f) => f.confidence === "your_rights").length,
      other: findings.filter((f) => f.confidence === "good_to_know" || f.confidence === "next_step").length,
    },
  };
}
