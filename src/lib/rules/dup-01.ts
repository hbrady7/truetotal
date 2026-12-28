/**
 * DUP-01: the same charge listed more than once (same code, date, quantity and
 * price), with no modifier that marks a repeat or a separate service.
 */
import { billSetting } from "./setting";
import { REPEAT_MODIFIERS, SOURCES } from "./sources";
import type { Finding, Rule } from "./types";
import { BILLING_CALL, BILLING_LETTER, billDocuments, exactDuplicateGroups, lineName, makeFinding, money, onDate } from "./util";

export const dup01: Rule = {
  id: "DUP-01",
  version: "1.0.0",
  title: "Charge listed twice",
  run({ case: c, data }) {
    const findings: Finding[] = [];
    for (const doc of billDocuments(c.documents)) {
      const setting = billSetting(doc);
      for (const group of exactDuplicateGroups(doc)) {
        const modifierSets = new Set(group.map((l) => l.modifiers.join(",")));
        const marked = group.some((l) => l.modifiers.some((m) => REPEAT_MODIFIERS.has(m)));
        if (marked || modifierSets.size > 1) continue;
        const [first, ...extras] = group as [(typeof group)[number], ...typeof group];
        const totalUnits = group.reduce((s, l) => s + l.units, 0);
        const limit = first.code ? data.mue?.(first.code, setting) : undefined;
        const overLimit = limit !== undefined && totalUnits > limit.max;
        const impactByLine = Object.fromEntries(extras.map((l) => [l.id, l.amountCents]));
        const total = extras.reduce((s, l) => s + l.amountCents, 0);
        findings.push(
          makeFinding(
            {
              ruleId: "DUP-01",
              ruleVersion: "1.0.0",
              dataVersions: limit ? [`mue ${data.versions.mue ?? ""}`.trim()] : [],
              title: `Listed ${group.length === 2 ? "twice" : `${group.length} times`}: ${first.description || first.code || "a charge"}`,
              summary: `${lineName(first)} appears ${group.length} times ${onDate(first.date)}, each time with the same quantity and price (${money(first.amountCents)}).`,
              why: "Being charged more than once for the same thing is one of the most common billing mistakes. If you only had it once, the extra charge should come off the bill.",
              confidence: overLimit ? "likely_mistake" : "worth_asking",
              confidenceReason: overLimit
                ? `Medicare's limit for this code is ${limit!.max} per day, and these lines add up to ${totalUnits}.`
                : "Sometimes a test or medicine really is given more than once in a day. These lines don't show a modifier that usually marks a repeat, so it's worth asking.",
              evidence: [{ docId: doc.id, lineIds: group.map((l) => l.id) }],
              impactByLine,
              impactExplanation: `${extras.length} extra ${extras.length === 1 ? "charge" : "charges"} × ${money(first.amountCents)} = ${money(total)}.`,
              sources: limit ? [SOURCES.billErrors, SOURCES.mue] : [SOURCES.billErrors],
              nextSteps: [BILLING_LETTER, BILLING_CALL],
            },
            `${doc.id}:${group.map((l) => l.id).join("+")}`,
          ),
        );
      }
    }
    return findings;
  },
};
