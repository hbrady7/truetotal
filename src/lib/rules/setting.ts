/**
 * Works out what kind of bill a document is, because Medicare's rules differ:
 * hospital outpatient claims use the hospital NCCI and MUE tables, doctor bills
 * use the practitioner tables, and NCCI edits don't apply to inpatient stays.
 */
import { daysBetween } from "@/lib/dates";
import type { BillLine, CaseDocument } from "@/lib/model";
import type { Setting } from "./types";

/** Room and board revenue codes (0100–0219). */
export function isRoomAndBoard(line: Pick<BillLine, "revenueCode" | "description">): boolean {
  if (line.revenueCode) {
    const n = Number(line.revenueCode);
    return n >= 100 && n <= 219;
  }
  return /\b(room\s*(&|and)\s*board|semi-?private\s*room|private\s*room|icu\s*room)\b/i.test(line.description);
}

const FACILITY_NAME = /\b(hospital|medical\s+center|regional\s+medical|health\s+system|infirmary)\b/i;
const PROFESSIONAL_NAME = /\b(physicians?|medical\s+group|associates|anesthesia|radiology|pathology|emergency\s+(physicians|group)|m\.?d\.?|p\.?c\.?|pllc)\b/i;

export function billSetting(doc: CaseDocument): Setting {
  const lines = doc.lines.filter((l) => l.kind === "charge");
  const provider = doc.header.provider ?? "";
  const facilityByName = FACILITY_NAME.test(provider) && !PROFESSIONAL_NAME.test(provider);
  const hasRevenueCodes = lines.some((l) => l.revenueCode) || (facilityByName && lines.length > 0);
  const { admissionDate, dischargeDate } = doc.header;
  const stayNights = admissionDate && dischargeDate ? daysBetween(admissionDate, dischargeDate) : 0;
  if (stayNights >= 1 || lines.some(isRoomAndBoard)) return "inpatient";
  if (hasRevenueCodes) return "outpatient_hospital";
  if (lines.some((l) => l.code)) return "professional";
  return "unknown";
}
