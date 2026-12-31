/**
 * NCCI-01: two codes billed on the same day that Medicare's National Correct
 * Coding Initiative says shouldn't both be paid (the column 2 code is part of
 * the column 1 code). Applies to hospital outpatient and professional bills.
 */
import { ncciActiveOn } from "@/lib/data/loader";
import type { BillLine } from "@/lib/model";
import { billSetting } from "./setting";
import { NCCI_BYPASS_MODIFIERS, SOURCES } from "./sources";
import type { Finding, Rule } from "./types";
import { BILLING_CALL, BILLING_LETTER, billDocuments, charges, lineName, makeFinding, money, onDate } from "./util";

export const ncci01: Rule = {
  id: "NCCI-01",
  version: "1.0.0",
  title: "Codes that shouldn't be billed together",
  run({ case: c, data }) {
    const findings: Finding[] = [];
    if (!data.ncci) return findings;
    for (const doc of billDocuments(c.documents)) {
      const setting = billSetting(doc);
      if (setting !== "outpatient_hospital" && setting !== "professional") continue;
      const byDate = new Map<string, BillLine[]>();
      for (const line of charges(doc)) {
        if (!line.code || !line.date) continue;
        byDate.set(line.date, [...(byDate.get(line.date) ?? []), line]);
      }
      const seen = new Set<string>();
      for (const [date, lines] of byDate) {
        for (const a of lines) {
          const edits = data.ncci(a.code!, setting);
          if (!edits || edits.length === 0) continue;
          for (const b of lines) {
            if (b === a || b.code === a.code) continue;
            const edit = edits.find((e) => e.column2 === b.code && ncciActiveOn(e, date));
            if (!edit) continue;
            const key = `${a.id}>${b.id}`;
            if (seen.has(key)) continue;
            seen.add(key);
            const bypassed = edit.modifierAllowed && [...a.modifiers, ...b.modifiers].some((m) => NCCI_BYPASS_MODIFIERS.has(m));
            if (bypassed) continue;
            findings.push(
              makeFinding(
                {
                  ruleId: "NCCI-01",
                  ruleVersion: "1.0.0",
                  dataVersions: [`ncci-ptp ${data.versions["ncci-ptp"] ?? ""}`.trim()],
                  title: `Billed together when they usually shouldn't be: ${b.description || b.code}`,
                  summary: `${lineName(b)} is billed along with ${lineName(a)} ${onDate(date)}. Medicare's coding rules treat ${b.code} as part of ${a.code} when both are done the same day.`,
                  why: "When one service is normally included in another, billing both is called unbundling. Medicare's correct coding edits flag these pairs, and many insurers use the same edits.",
                  confidence: edit.modifierAllowed ? "worth_asking" : "likely_mistake",
                  confidenceReason: edit.modifierAllowed
                    ? "These two can be billed together in some situations, marked with a special modifier, but the bill doesn't show one."
                    : "Medicare's edit for this pair says the second code is never paid separately on the same day.",
                  evidence: [{ docId: doc.id, lineIds: [a.id, b.id] }],
                  impactByLine: { [b.id]: b.amountCents },
                  impactExplanation: `The charge for ${b.code} (${money(b.amountCents)}) would come off if it's included in ${a.code}.`,
                  sources: [SOURCES.ptp, SOURCES.ncciGuidance],
                  nextSteps: [BILLING_LETTER, BILLING_CALL],
                },
                `${doc.id}:${a.id}>${b.id}`,
              ),
            );
          }
        }
      }
    }
    return findings;
  },
};
