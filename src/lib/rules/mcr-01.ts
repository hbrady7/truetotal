/**
 * MCR-01: with Original Medicare, a doctor's charge above Medicare's limiting
 * charge. A non-participating doctor who doesn't accept assignment can charge
 * at most 115% of the non-participating fee schedule amount (42 CFR 414.48),
 * which is 95% of the regular amount (42 CFR 414.20). Doctors who accept
 * assignment can only charge the deductible and coinsurance, which is less.
 */
import { billSetting } from "./setting";
import { SOURCES } from "./sources";
import type { Finding, Rule } from "./types";
import { billDocuments, charges, lineName, makeFinding, money } from "./util";

/** 115% of 95% of the fee schedule amount. */
export const LIMITING_CHARGE_FACTOR = 1.15 * 0.95;
const MIN_OVER_CENTS = 100;

export const mcr01: Rule = {
  id: "MCR-01",
  version: "1.0.0",
  title: "Above Medicare's limiting charge",
  run({ case: c, data }) {
    const findings: Finding[] = [];
    if (c.answers.coverage !== "original_medicare" || !data.medicarePrice) return findings;
    for (const bill of billDocuments(c.documents)) {
      if (billSetting(bill) !== "professional") continue;
      const noCredits = (bill.header.totals.insurancePaymentsCents ?? 0) === 0 && (bill.header.totals.adjustmentsCents ?? 0) === 0;
      const over: { id: string; name: string; asked: number; limit: number; local: boolean }[] = [];
      for (const line of charges(bill)) {
        const price = data.medicarePrice(line, "professional", c.answers.zip);
        if (!price || price.source !== "pfs") continue;
        // What the bill asks the person to pay for this line.
        const asked = line.patientBalanceCents ?? (noCredits ? line.amountCents : undefined);
        if (asked === undefined) continue;
        const limit = Math.round(price.cents * LIMITING_CHARGE_FACTOR);
        if (asked - limit >= MIN_OVER_CENTS) over.push({ id: line.id, name: lineName(line), asked, limit, local: Boolean(price.local) });
      }
      if (over.length === 0) continue;
      const local = over.every((o) => o.local);
      const top = [...over].sort((a, b) => b.asked - b.limit - (a.asked - a.limit))[0]!;
      const where = local ? " in your area" : "";
      findings.push(
        makeFinding(
          {
            ruleId: "MCR-01",
            ruleVersion: "1.0.0",
            dataVersions: [`pfs ${data.versions.pfs ?? ""}`.trim()],
            title: over.length === 1 ? "A charge is above Medicare's limit" : `${over.length} charges are above Medicare's limit`,
            summary: `For example, the bill asks ${money(top.asked)} for ${top.name}. With Original Medicare, the most a doctor can charge you for this${where} is about ${money(top.limit)}.`,
            why: "Medicare limits what doctors can charge people with Original Medicare. A doctor who doesn't accept Medicare's approved amount can charge at most 15% more than their Medicare fee (the \"limiting charge\"). A doctor who does accept it can only charge your deductible and coinsurance.",
            confidence: local ? "likely_mistake" : "worth_asking",
            confidenceReason: local
              ? "We used Medicare's fee for your area. The limit doesn't apply if you signed a private contract with a doctor who has opted out of Medicare."
              : "We used Medicare's national fee because we don't have your ZIP code, so the exact limit where you live may differ a little.",
            evidence: [{ docId: bill.id, lineIds: over.map((o) => o.id) }],
            impactByLine: Object.fromEntries(over.map((o) => [o.id, o.asked - o.limit])),
            impactExplanation: `Each charge minus its limit (Medicare's fee × 0.95 × 1.15). For ${top.name}: ${money(top.asked)} − ${money(top.limit)} = ${money(top.asked - top.limit)}.`,
            sources: [SOURCES.limitingCharge, SOURCES.nonParticipatingFee, SOURCES.pfs],
            nextSteps: [{ kind: "letter", template: "balance-billing-dispute", label: "Create the letter" }],
          },
          `${bill.id}:limiting-charge`,
        ),
      );
    }
    return findings;
  },
};
