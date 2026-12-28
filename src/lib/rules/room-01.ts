/**
 * ROOM-01: more days of room and board than the stay allows. Medicare counts
 * the day of admission but not the day of discharge, unless both are the same day.
 */
import { daysBetween, formatLongDate } from "@/lib/dates";
import { isRoomAndBoard } from "./setting";
import { SOURCES } from "./sources";
import type { Finding, Rule } from "./types";
import { BILLING_CALL, BILLING_LETTER, billDocuments, charges, makeFinding, money, unitPriceCents } from "./util";

export const room01: Rule = {
  id: "ROOM-01",
  version: "1.0.0",
  title: "Extra room and board days",
  run({ case: c }) {
    const findings: Finding[] = [];
    for (const doc of billDocuments(c.documents)) {
      const { admissionDate, dischargeDate } = doc.header;
      if (!admissionDate || !dischargeDate || dischargeDate < admissionDate) continue;
      const allowed = Math.max(1, daysBetween(admissionDate, dischargeDate));
      const rooms = charges(doc).filter(isRoomAndBoard);
      const billed = rooms.reduce((s, l) => s + l.units, 0);
      if (rooms.length === 0 || billed <= allowed) continue;
      const extra = billed - allowed;
      // Take the extra days from the latest-dated room lines first (usually the discharge day).
      const ordered = [...rooms].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
      const impactByLine: Record<string, number> = {};
      let remaining = extra;
      for (const line of ordered) {
        if (remaining <= 0) break;
        const take = Math.min(remaining, line.units);
        impactByLine[line.id] = Math.round(take * unitPriceCents(line));
        remaining -= take;
      }
      const total = Object.values(impactByLine).reduce((s, v) => s + v, 0);
      findings.push(
        makeFinding(
          {
            ruleId: "ROOM-01",
            ruleVersion: "1.0.0",
            title: `${extra === 1 ? "An extra day" : `${extra} extra days`} of room and board`,
            summary: `You were admitted ${formatLongDate(admissionDate)} and went home ${formatLongDate(dischargeDate)}: ${allowed} ${allowed === 1 ? "day" : "days"} of room and board. The bill charges for ${billed}.`,
            why: "Hospitals usually don't charge a room for the day you go home. Medicare's rules count the day you arrive but not the day you leave, unless you arrive and leave the same day.",
            confidence: "likely_mistake",
            confidenceReason: "The bill's own admission and discharge dates allow fewer room days than it charges. One exception: some hospitals charge when a patient chooses to stay past checkout time.",
            evidence: [{ docId: doc.id, lineIds: rooms.map((l) => l.id) }],
            impactByLine,
            impactExplanation: `${extra} extra ${extra === 1 ? "day" : "days"} at the daily room rate = ${money(total)}.`,
            sources: [SOURCES.inpatientDays],
            nextSteps: [BILLING_LETTER, BILLING_CALL],
          },
          `${doc.id}:room`,
        ),
      );
    }
    return findings;
  },
};
