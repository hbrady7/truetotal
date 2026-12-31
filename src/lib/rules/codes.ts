/**
 * Groups of codes some rules need to recognize. HCPCS meanings come from CMS's
 * public HCPCS file; CPT ranges are described only in our own words.
 */
import type { BillLine } from "@/lib/model";

/** Air ambulance transport and mileage, fixed or rotary wing (HCPCS A0430, A0431, A0435, A0436). */
export const AIR_AMBULANCE_CODES = new Set(["A0430", "A0431", "A0435", "A0436"]);

/** Ground ambulance transport and mileage (basic and advanced life support, specialty care, neonatal). */
export const GROUND_AMBULANCE_CODES = new Set(["A0225", "A0380", "A0390", "A0425", "A0426", "A0427", "A0428", "A0429", "A0433", "A0434"]);

export type AmbulanceKind = "air" | "ground";

export function ambulanceKind(line: Pick<BillLine, "code" | "revenueCode" | "description">): AmbulanceKind | null {
  if (line.code && AIR_AMBULANCE_CODES.has(line.code)) return "air";
  if (line.code && GROUND_AMBULANCE_CODES.has(line.code)) return "ground";
  if (/\b(air\s*ambulance|rotary\s*wing|fixed\s*wing|helicopter)\b/i.test(line.description)) return "air";
  // Hospital bills list ambulance rides under revenue codes 0540–0549.
  if ((line.revenueCode && /^054\d$/.test(line.revenueCode)) || /\bambulance\b/i.test(line.description)) return "ground";
  return null;
}

/**
 * Kinds of care the No Surprises Act calls "ancillary": out-of-network
 * clinicians who provide them at an in-network facility can't ask patients to
 * give up their protections (45 CFR 149.420(b)).
 */
export type AncillaryKind =
  | "anesthesia"
  | "radiology"
  | "lab or pathology"
  | "emergency care"
  | "hospital care"
  | "critical care"
  | "newborn care"
  | "a heart test"
  | "an assistant surgeon";

const ASSISTANT_SURGEON_MODIFIERS = new Set(["80", "81", "82", "AS"]);

export function ancillaryKind(line: Pick<BillLine, "code" | "modifiers">): AncillaryKind | null {
  const code = line.code ?? "";
  if (/^\d{5}$/.test(code)) {
    const n = Number(code);
    if ((n >= 100 && n <= 1999) || (n >= 99100 && n <= 99140)) return "anesthesia";
    if (n >= 70010 && n <= 79999) return "radiology";
    if (n >= 80047 && n <= 89398) return "lab or pathology";
    if (n >= 99281 && n <= 99285) return "emergency care";
    if (n >= 99221 && n <= 99239) return "hospital care";
    if (n >= 99291 && n <= 99292) return "critical care";
    if (n >= 99468 && n <= 99480) return "newborn care";
    if ((n >= 93000 && n <= 93042) || (n >= 93303 && n <= 93356)) return "a heart test";
  }
  // Proprietary laboratory analyses: four digits and a U.
  if (/^\d{4}U$/.test(code)) return "lab or pathology";
  if (line.modifiers.some((m) => ASSISTANT_SURGEON_MODIFIERS.has(m))) return "an assistant surgeon";
  return null;
}

/** A hospital outpatient clinic visit (HCPCS G0463), a clinic revenue code (0510–0519), or a line called a facility fee. */
export function isFacilityFee(line: Pick<BillLine, "code" | "revenueCode" | "description">): boolean {
  return line.code === "G0463" || Boolean(line.revenueCode && /^051\d$/.test(line.revenueCode)) || /\bfacility\s*fee\b/i.test(line.description);
}

/** Interest, finance charges, late fees and collection fees added to a bill. */
export function isInterestOrFee(line: Pick<BillLine, "description">): boolean {
  return /\b(interest|finance\s*charges?|late\s*(fees?|charges?)|collection\s*(fees?|costs?))\b/i.test(line.description);
}
