/**
 * DATE-01: a charge dated before the admission date or after the discharge date
 * of a hospital stay (likely), or outside the service dates printed on the bill (worth asking).
 */
import { formatLongDate } from "@/lib/dates";
import { SOURCES } from "./sources";
import type { Finding, Rule } from "./types";
import { BILLING_CALL, BILLING_LETTER, billDocuments, charges, lineName, makeFinding, money } from "./util";

export const date01: Rule = {
  id: "DATE-01",
  version: "1.0.0",
  title: "Charge dated outside your stay",
  run({ case: c }) {
    const findings: Finding[] = [];
    for (const doc of billDocuments(c.documents)) {
      const { admissionDate, dischargeDate, serviceFromDate, serviceToDate } = doc.header;
      const stay = admissionDate && dischargeDate && admissionDate <= dischargeDate;
      const from = stay ? admissionDate : serviceFromDate;
      const to = stay ? dischargeDate : serviceToDate;
      if (!from || !to || from > to) continue;
      for (const line of charges(doc)) {
        if (!line.date || (line.date >= from && line.date <= to)) continue;
        const before = line.date < from;
        findings.push(
          makeFinding(
            {
              ruleId: "DATE-01",
              ruleVersion: "1.0.0",
              title: stay ? "Charge dated outside your hospital stay" : "Charge dated outside the service dates",
              summary: `${lineName(line)} is dated ${formatLongDate(line.date)}, which is ${before ? "before" : "after"} ${stay ? (before ? "you were admitted" : "you went home") : "the service dates on the bill"} (${formatLongDate(from)} to ${formatLongDate(to)}).`,
              why: "Charges should only be for days you were there. A date outside your stay can mean another patient's charge, or a typing mistake.",
              confidence: stay ? "likely_mistake" : "worth_asking",
              confidenceReason: stay
                ? "The bill's own admission and discharge dates don't include this date."
                : "The bill lists a range of service dates. This charge falls outside it, but the range may only cover part of your care.",
              evidence: [{ docId: doc.id, lineIds: [line.id] }],
              impactByLine: { [line.id]: line.amountCents },
              impactExplanation: `If the charge isn't yours, ${money(line.amountCents)} should come off.`,
              sources: [SOURCES.billErrors, SOURCES.readBill],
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
