/**
 * What the Claude reader returns, as a Zod schema for the API's structured
 * outputs. It holds only what's printed on the document: never the patient's
 * name, address or birth date. Example values in descriptions are made up.
 *
 * Structured outputs ignore numeric and length limits, so the schema has none;
 * the browser checks every value before using it (see convert.ts).
 */
import { z } from "zod";
import { DOCUMENT_KINDS } from "@/lib/model/constants";

const date = z.string().nullable().describe("A date as YYYY-MM-DD, or null if it isn't printed");
const cents = z.number().int().nullable().describe("An amount in cents (for example $1,234.50 is 123450), or null if it isn't printed");

export const LINE_FIELDS = ["date", "revenueCode", "code", "modifiers", "description", "units", "amount"] as const;

export const ClaudeLineSchema = z.object({
  page: z.number().int().describe("The page this line is on, starting at 1"),
  date: date.describe("The date of service for this line as YYYY-MM-DD, or null if this line has no date"),
  revenueCode: z.string().nullable().describe("The revenue code as printed, 4 digits with a leading zero (for example 0300), or null"),
  code: z.string().nullable().describe("The CPT, HCPCS or NDC code exactly as printed, without modifiers, or null if there is none"),
  codeType: z.enum(["cpt", "hcpcs", "ndc", "drg", "unknown"]).nullable().describe("What kind of code `code` is, or null if there is no code"),
  modifiers: z.array(z.string()).describe("Two-character modifiers printed with the code (for example 25 or RT); empty if none"),
  description: z.string().describe("The description exactly as printed, abbreviations and all"),
  units: z.number().describe("The quantity or units as printed; 1 if no quantity is printed"),
  amountCents: z.number().int().describe("The line's amount in cents. Payments, adjustments and credits are negative."),
  kind: z.enum(["charge", "payment", "adjustment"]),
  insurancePaidCents: cents.describe("What insurance paid on this line, if the line shows it, in cents, or null"),
  adjustmentCents: cents.describe("The adjustment or discount on this line, if shown, in cents, or null"),
  patientBalanceCents: cents.describe("What the patient owes for this line, if shown, in cents, or null"),
  confidence: z.enum(["high", "medium", "low"]).describe("How sure you are that the whole line is read correctly"),
  unsure: z.array(z.enum(LINE_FIELDS)).describe("Fields you couldn't read with confidence (blurry, cut off, smudged or ambiguous); empty if all are clear"),
});

export const ClaudeEobLineSchema = z.object({
  date,
  code: z.string().nullable(),
  description: z.string(),
  billedCents: cents,
  allowedCents: cents,
  planPaidCents: cents,
  deductibleCents: cents,
  copayCents: cents,
  coinsuranceCents: cents,
  notCoveredCents: cents,
  patientResponsibilityCents: cents,
  remarkCodes: z.array(z.string()).describe("Remark or reason codes printed for this service; empty if none"),
});

export const ClaudeDocumentSchema = z.object({
  kind: z.enum(DOCUMENT_KINDS).describe("itemized_bill lists charges line by line; summary_bill shows only totals"),
  header: z.object({
    provider: z.string().nullable().describe("The hospital, practice or company that sent the bill"),
    statementDate: date,
    dueDate: date,
    accountNumber: z.string().nullable(),
    admissionDate: date,
    dischargeDate: date,
    serviceFromDate: date,
    serviceToDate: date,
    insurerName: z.string().nullable().describe("The insurance company or plan named on the document, or null"),
    totals: z.object({
      chargesCents: cents.describe("Total charges, in cents"),
      insurancePaymentsCents: cents.describe("Total insurance payments, as a positive number of cents"),
      adjustmentsCents: cents.describe("Total adjustments or discounts, as a positive number of cents"),
      patientPaymentsCents: cents.describe("Total payments the patient made, as a positive number of cents"),
      amountDueCents: cents.describe("The amount due or balance the patient is asked to pay, in cents"),
    }),
  }),
  lines: z.array(ClaudeLineSchema).describe("Every charge, payment and adjustment line, in printed order. Skip subtotals, totals and section headings."),
  eob: z
    .object({
      claimNumber: z.string().nullable(),
      providerName: z.string().nullable(),
      networkStatus: z.enum(["in", "out", "unknown"]),
      denied: z.boolean().describe("True if the plan refused to pay for the claim or any service on it"),
      lines: z.array(ClaudeEobLineSchema),
      totals: z.object({ billedCents: cents, allowedCents: cents, planPaidCents: cents, patientResponsibilityCents: cents }),
    })
    .nullable()
    .describe("Only for an Explanation of Benefits from an insurer; null for anything else"),
  notes: z.array(z.string()).describe("Up to three short notes in plain English about reading problems (for example: Page 2 is cut off at the bottom). Empty if none."),
});

export type ClaudeDocument = z.infer<typeof ClaudeDocumentSchema>;
export type ClaudeLine = z.infer<typeof ClaudeLineSchema>;

/** What the plain-English summary returns. */
export const ClaudeSummarySchema = z.object({
  summary: z.string().describe("Three to five short sentences in plain English, at about an 8th-grade reading level"),
});
export type ClaudeSummary = z.infer<typeof ClaudeSummarySchema>;
