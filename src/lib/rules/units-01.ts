/**
 * UNITS-01: more units of a service in one day than Medicare's Medically
 * Unlikely Edit (MUE) allows. Lines that are exact duplicates are left to DUP-01.
 */
import type { BillLine } from "@/lib/model";
import { billSetting } from "./setting";
import { SOURCES } from "./sources";
import type { Finding, Rule } from "./types";
import { BILLING_CALL, BILLING_LETTER, billDocuments, charges, exactDuplicateGroups, lineName, makeFinding, money, onDate, unitPriceCents } from "./util";

const REASONS: Record<1 | 2 | 3, string> = {
  1: "Medicare applies this limit to each line of a bill.",
  2: "This limit comes from Medicare policy or the code's own definition, so it is very rarely exceeded correctly.",
  3: "This limit is based on what is clinically likely. A rare case can exceed it with medical records that explain why.",
};

export const units01: Rule = {
  id: "UNITS-01",
  version: "1.0.0",
  title: "More than one day allows",
  run({ case: c, data }) {
    const findings: Finding[] = [];
    if (!data.mue) return findings;
    for (const doc of billDocuments(c.documents)) {
      const setting = billSetting(doc);
      if (setting === "inpatient") continue;
      const duplicateLineIds = new Set(exactDuplicateGroups(doc).flat().map((l) => l.id));
      const groups = new Map<string, BillLine[]>();
      for (const line of charges(doc)) {
        if (!line.code) continue;
        const key = `${line.date ?? ""}|${line.code}`;
        groups.set(key, [...(groups.get(key) ?? []), line]);
      }
      for (const group of groups.values()) {
        const code = group[0]!.code!;
        const limit = data.mue(code, setting);
        if (!limit) continue;
        // Per-line limits (indicator 1) check each line; per-day limits check the total.
        const candidates: BillLine[][] = limit.indicator === 1 ? group.map((l) => [l]) : [group];
        for (const lines of candidates) {
          if (lines.every((l) => duplicateLineIds.has(l.id))) continue;
          const units = lines.reduce((s, l) => s + l.units, 0);
          if (units <= limit.max) continue;
          const over = units - limit.max;
          // Attribute the excess to the last lines first, at their own unit price.
          const impactByLine: Record<string, number> = {};
          let remaining = over;
          for (const line of [...lines].reverse()) {
            if (remaining <= 0) break;
            const take = Math.min(remaining, line.units);
            impactByLine[line.id] = Math.round(take * unitPriceCents(line));
            remaining -= take;
          }
          const total = Object.values(impactByLine).reduce((s, v) => s + v, 0);
          const first = lines[0]!;
          findings.push(
            makeFinding(
              {
                ruleId: "UNITS-01",
                ruleVersion: "1.0.0",
                dataVersions: [`mue ${data.versions.mue ?? ""}`.trim()],
                title: `More than one day allows: ${first.description || code}`,
                summary: `The bill lists ${units} ${units === 1 ? "unit" : "units"} of ${lineName(first)} ${onDate(first.date)}. Medicare's limit is ${limit.max} per ${limit.indicator === 1 ? "line" : "day"}.`,
                why: "Medicare sets the most units of each service a person would normally get in one day. Going over usually means a typing or coding mistake. Many insurers use the same limits.",
                confidence: limit.indicator === 2 ? "likely_mistake" : "worth_asking",
                confidenceReason: REASONS[limit.indicator],
                evidence: [{ docId: doc.id, lineIds: lines.map((l) => l.id) }],
                impactByLine,
                impactExplanation: `${over} ${over === 1 ? "unit" : "units"} over the limit × ${money(Math.round(unitPriceCents(first)))} per unit = ${money(total)}.`,
                sources: [SOURCES.mue, SOURCES.ncciTools],
                nextSteps: [BILLING_LETTER, BILLING_CALL],
              },
              `${doc.id}:${first.date ?? ""}:${code}:${lines.map((l) => l.id).join("+")}`,
            ),
          );
        }
      }
    }
    return findings;
  },
};
