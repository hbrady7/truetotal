/**
 * PRICE-02: a charge above the hospital's posted discounted cash price, when
 * the person looked it up. Hospitals must post standard charges, including the
 * discounted cash price (45 CFR 180.20, 180.50).
 */
import { SOURCES } from "./sources";
import type { Finding, Rule } from "./types";
import { billDocuments, charges, lineName, makeFinding, money } from "./util";

const MIN_GAP_CENTS = 100;

export const price02: Rule = {
  id: "PRICE-02",
  version: "1.0.0",
  title: "Above the posted cash price",
  run({ case: c }) {
    const findings: Finding[] = [];
    const prices = c.answers.cashPrices ?? {};
    if (Object.keys(prices).length === 0) return findings;
    for (const bill of billDocuments(c.documents)) {
      const over = charges(bill)
        .map((line) => ({ line, cash: prices[line.id] }))
        .filter((x): x is { line: (typeof x)["line"]; cash: number } => x.cash !== undefined && x.cash >= 0 && x.line.amountCents - x.cash >= MIN_GAP_CENTS);
      if (over.length === 0) continue;
      const top = [...over].sort((a, b) => b.line.amountCents - b.cash - (a.line.amountCents - a.cash))[0]!;
      findings.push(
        makeFinding(
          {
            ruleId: "PRICE-02",
            ruleVersion: "1.0.0",
            title: over.length === 1 ? "A charge is above the hospital's posted cash price" : `${over.length} charges are above the hospital's posted cash price`,
            summary: `For example, ${lineName(top.line)} is ${money(top.line.amountCents)} on your bill. You found a posted cash price of ${money(top.cash)}.`,
            why: "Hospitals must post their prices online, including a discounted cash price for people who pay without insurance. Ask the billing office to charge you the cash price.",
            confidence: "worth_asking",
            confidenceReason: "This is based on the cash prices you entered. Check that each one is for the same service and quantity.",
            evidence: [{ docId: bill.id, lineIds: over.map((x) => x.line.id) }],
            impactByLine: Object.fromEntries(over.map((x) => [x.line.id, x.line.amountCents - x.cash])),
            impactExplanation: `Each charge minus the posted cash price. For ${lineName(top.line)}: ${money(top.line.amountCents)} − ${money(top.cash)} = ${money(top.line.amountCents - top.cash)}.`,
            sources: [SOURCES.standardCharges, SOURCES.cashPrice],
            nextSteps: [{ kind: "letter", template: "price-request", label: "Ask for the cash price" }],
          },
          `${bill.id}:cash-price`,
        ),
      );
    }
    return findings;
  },
};
