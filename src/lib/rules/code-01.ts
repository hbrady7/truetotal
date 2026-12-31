/**
 * CODE-01: a code that wasn't valid on the date of service (HCPCS Level II
 * added later or already ended), or that we can't find in Medicare's code lists.
 */
import { formatLongDate } from "@/lib/dates";
import { SOURCES } from "./sources";
import type { Finding, Rule } from "./types";
import { BILLING_CALL, BILLING_LETTER, billDocuments, charges, lineName, makeFinding, money } from "./util";

export const code01: Rule = {
  id: "CODE-01",
  version: "1.0.0",
  title: "Code that wasn't valid",
  run({ case: c, data }) {
    const findings: Finding[] = [];
    for (const doc of billDocuments(c.documents)) {
      for (const line of charges(doc)) {
        if (!line.code || !line.date || line.codeType === "ndc") continue;
        const year = Number(line.date.slice(0, 4));
        let invalid: "ended_or_not_started" | "not_found" | null = null;
        if (/^[A-V]\d{4}$/.test(line.code)) {
          const valid = data.hcpcsValidOn?.(line.code, line.date);
          if (valid === false) invalid = "ended_or_not_started";
          else if (valid === undefined && data.hcpcsValidOn && year >= 2025) invalid = "not_found";
        } else {
          const known = data.knownCode?.(line.code, year);
          if (known === false) invalid = "not_found";
        }
        if (!invalid) continue;
        const likely = invalid === "ended_or_not_started";
        findings.push(
          makeFinding(
            {
              ruleId: "CODE-01",
              ruleVersion: "1.0.0",
              dataVersions: [`hcpcs ${data.versions.hcpcs ?? ""}`.trim(), `pfs ${data.versions.pfs ?? ""}`.trim()],
              title: `${likely ? "Code not valid on that date" : "Code we couldn't find"}: ${line.code}`,
              summary: likely
                ? `${lineName(line)} is dated ${formatLongDate(line.date)}, but Medicare's code list shows ${line.code} could not be used on that date.`
                : `We couldn't find ${line.code} in Medicare's code lists for ${year}. It may be mistyped on the bill, or out of date.`,
              why: "Every charge should use a code that existed on the date of service. A wrong code can mean the wrong price, or that insurance will deny the charge.",
              confidence: likely ? "likely_mistake" : "worth_asking",
              confidenceReason: likely
                ? "Medicare's quarterly code file lists the dates each code may be used."
                : "Our lists cover the codes Medicare uses. A few valid codes aren't in them, so this is worth asking about, not proof of a mistake.",
              evidence: [{ docId: doc.id, lineIds: [line.id] }],
              impactByLine: { [line.id]: line.amountCents },
              impactExplanation: `If the code is wrong, the charge of ${money(line.amountCents)} may need to be corrected or removed.`,
              sources: likely ? [SOURCES.hcpcs] : [SOURCES.hcpcs, SOURCES.pfs],
              nextSteps: [BILLING_LETTER, BILLING_CALL],
            },
            `${doc.id}:${line.id}`,
          ),
        );
      }
    }
    return findings;
  },
};
