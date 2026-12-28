/**
 * The data model for a bill check. Everything here lives only in the
 * person's browser. Money is integer cents; dates are ISO "YYYY-MM-DD".
 */
import { z } from "zod";

export const DOCUMENT_KINDS = [
  "itemized_bill",
  "summary_bill",
  "eob",
  "collection_letter",
  "good_faith_estimate",
  "other",
] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

export const DOCUMENT_KIND_LABELS: Record<DocumentKind, string> = {
  itemized_bill: "Itemized bill",
  summary_bill: "Summary bill",
  eob: "Explanation of Benefits (EOB)",
  collection_letter: "Collection letter",
  good_faith_estimate: "Good Faith Estimate",
  other: "Other document",
};

export const CODE_TYPES = ["cpt", "hcpcs", "revenue", "ndc", "drg", "unknown"] as const;
export type CodeType = (typeof CODE_TYPES)[number];

export const LINE_KINDS = ["charge", "payment", "adjustment"] as const;
export type LineKind = (typeof LINE_KINDS)[number];

export const READ_SOURCES = ["pdf-text", "pdf-ocr", "image-ocr", "claude", "manual", "paste", "sample"] as const;
export type ReadSource = (typeof READ_SOURCES)[number];

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const cents = z.number().int().safe();
const confidence = z.number().min(0).max(1);

export const LineFieldSchema = z.enum(["date", "revenueCode", "code", "modifiers", "description", "units", "amount"]);
export type LineField = z.infer<typeof LineFieldSchema>;

export const BillLineSchema = z.object({
  id: z.string(),
  docId: z.string(),
  page: z.number().int().positive().optional(),
  /** Date of service. */
  date: isoDate.optional(),
  /** Revenue code as printed, normalized to 4 digits (e.g. "0450"). */
  revenueCode: z.string().regex(/^\d{4}$/).optional(),
  /** CPT, HCPCS, NDC or other procedure code. */
  code: z.string().max(20).optional(),
  codeType: z.enum(CODE_TYPES).optional(),
  modifiers: z.array(z.string().max(4)).max(6).default([]),
  /** Description exactly as printed on the bill. */
  description: z.string().max(400).default(""),
  units: z.number().positive().max(100_000).default(1),
  /** Charge for the line in cents. Negative for credits. */
  amountCents: cents,
  kind: z.enum(LINE_KINDS).default("charge"),
  /** Some statements show, per line, what insurance paid, adjustments and what's left for you. */
  insurancePaidCents: cents.optional(),
  adjustmentCents: cents.optional(),
  patientBalanceCents: cents.optional(),
  /** 0–1: how sure the reader is about this line overall. */
  confidence: confidence.default(1),
  /** Per-field confidence; fields below ~0.8 are highlighted for review. */
  fieldConfidence: z.partialRecord(LineFieldSchema, confidence).default({}),
  /** Things the person told us about this line. */
  flags: z
    .object({
      notRecognized: z.boolean().optional(),
      edited: z.boolean().optional(),
      added: z.boolean().optional(),
    })
    .default({}),
});
export type BillLine = z.infer<typeof BillLineSchema>;

export const TotalsSchema = z.object({
  chargesCents: cents.optional(),
  insurancePaymentsCents: cents.optional(),
  adjustmentsCents: cents.optional(),
  patientPaymentsCents: cents.optional(),
  amountDueCents: cents.optional(),
});
export type Totals = z.infer<typeof TotalsSchema>;

/** Facts from the top of the bill. Never the patient's name, address or birth date. */
export const HeaderFactsSchema = z.object({
  provider: z.string().max(200).optional(),
  statementDate: isoDate.optional(),
  dueDate: isoDate.optional(),
  accountNumber: z.string().max(60).optional(),
  admissionDate: isoDate.optional(),
  dischargeDate: isoDate.optional(),
  serviceFromDate: isoDate.optional(),
  serviceToDate: isoDate.optional(),
  /** The bill mentions an insurer or a claim, which suggests it was sent to insurance. */
  mentionsInsurance: z.boolean().optional(),
  insurerName: z.string().max(200).optional(),
  totals: TotalsSchema.default({}),
});
export type HeaderFacts = z.infer<typeof HeaderFactsSchema>;

/** One service line on an Explanation of Benefits. */
export const EobLineSchema = z.object({
  id: z.string(),
  date: isoDate.optional(),
  code: z.string().max(20).optional(),
  description: z.string().max(400).default(""),
  billedCents: cents.optional(),
  allowedCents: cents.optional(),
  planPaidCents: cents.optional(),
  deductibleCents: cents.optional(),
  copayCents: cents.optional(),
  coinsuranceCents: cents.optional(),
  notCoveredCents: cents.optional(),
  patientResponsibilityCents: cents.optional(),
  remarkCodes: z.array(z.string().max(12)).max(10).default([]),
  confidence: confidence.default(1),
});
export type EobLine = z.infer<typeof EobLineSchema>;

export const EobSchema = z.object({
  claimNumber: z.string().max(60).optional(),
  insurerName: z.string().max(200).optional(),
  providerName: z.string().max(200).optional(),
  networkStatus: z.enum(["in", "out", "unknown"]).default("unknown"),
  lines: z.array(EobLineSchema).default([]),
  totals: z
    .object({
      billedCents: cents.optional(),
      allowedCents: cents.optional(),
      planPaidCents: cents.optional(),
      patientResponsibilityCents: cents.optional(),
    })
    .default({}),
  denied: z.boolean().optional(),
});
export type Eob = z.infer<typeof EobSchema>;

export const CaseDocumentSchema = z.object({
  id: z.string(),
  name: z.string().max(200),
  kind: z.enum(DOCUMENT_KINDS),
  source: z.enum(READ_SOURCES),
  pageCount: z.number().int().nonnegative(),
  header: HeaderFactsSchema,
  lines: z.array(BillLineSchema),
  eob: EobSchema.optional(),
  /** Reader version that produced this, for traceability. */
  readerVersion: z.string(),
  readAt: z.string(),
  /** Short notes for the person, e.g. "Page 2 had no readable text". */
  notes: z.array(z.string().max(300)).default([]),
});
export type CaseDocument = z.infer<typeof CaseDocumentSchema>;

export function newId(prefix = "id"): string {
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}_${random}`;
}
