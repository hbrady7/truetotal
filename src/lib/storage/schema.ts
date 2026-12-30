/**
 * What a saved case holds. Cases live only in this browser (IndexedDB), and
 * case files a person imports are checked against this schema like any other
 * untrusted input.
 */
import { z } from "zod";
import { CaseDocumentSchema } from "@/lib/model";
import type { Answers } from "@/lib/rules/types";

const yesNo = z.enum(["yes", "no", "not_sure"]);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const cents = z.number().int().safe();

export const AnswersSchema: z.ZodType<Answers> = z
  .object({
    coverage: z.enum(["none", "employer_or_marketplace", "original_medicare", "medicare_advantage", "medicaid", "dual", "other", "not_sure"]).optional(),
    emergency: yesNo.optional(),
    providerInNetwork: yesNo.optional(),
    facilityInNetwork: yesNo.optional(),
    gotGoodFaithEstimate: yesNo.optional(),
    goodFaithEstimateCents: cents.optional(),
    scheduledAhead: yesNo.optional(),
    eobYouOweCents: cents.optional(),
    claimDenied: yesNo.optional(),
    denialDate: isoDate.optional(),
    qmb: yesNo.optional(),
    zip: z.string().regex(/^\d{5}$/).optional(),
    firstBillDate: isoDate.optional(),
    inCollections: yesNo.optional(),
    onCreditReport: yesNo.optional(),
    lastPaymentDate: isoDate.optional(),
    householdSize: z.number().int().min(1).max(20).optional(),
    annualIncomeCents: cents.optional(),
    hospital: z.object({ ccn: z.string().max(10), state: z.string().length(2) }).optional(),
    assistance: z.enum(["not_applied", "pending", "approved", "denied"]).optional(),
    paymentsMadeCents: cents.optional(),
    cashPrices: z.record(z.string().max(60), cents).optional(),
  })
  .strip();

export const TIMELINE_KINDS = ["created", "letter", "report", "call", "mail", "payment", "reply", "other"] as const;
export type TimelineKind = (typeof TIMELINE_KINDS)[number];

export const TimelineEntrySchema = z.object({
  id: z.string().max(40),
  /** When it happened (the person can change it), as YYYY-MM-DD. */
  date: isoDate,
  kind: z.enum(TIMELINE_KINDS),
  text: z.string().max(1000),
});
export type TimelineEntry = z.infer<typeof TimelineEntrySchema>;

export const ReminderSchema = z.object({
  id: z.string().max(80),
  date: isoDate,
  title: z.string().max(300),
  /** Why the date matters, in plain words. */
  basis: z.string().max(600).default(""),
  done: z.boolean().default(false),
});
export type Reminder = z.infer<typeof ReminderSchema>;

export const SavedLetterSchema = z.object({
  templateId: z.string().max(60),
  /** What the person typed into the letter's fields (their name, address and so on). */
  values: z.record(z.string().max(60), z.union([z.string().max(4000), z.number(), z.boolean()])),
  updatedAt: z.string().max(40),
});

export const SavedCaseSchema = z.object({
  format: z.literal("truetotal-case"),
  version: z.literal(1),
  id: z.string().max(40),
  name: z.string().min(1).max(120),
  createdAt: z.string().max(40),
  updatedAt: z.string().max(40),
  documents: z.array(CaseDocumentSchema).max(20),
  answers: AnswersSchema,
  notes: z.string().max(20_000).default(""),
  timeline: z.array(TimelineEntrySchema).max(500).default([]),
  reminders: z.array(ReminderSchema).max(100).default([]),
  letters: z.array(SavedLetterSchema).max(50).default([]),
});
export type SavedCase = z.infer<typeof SavedCaseSchema>;

/** An encrypted payload: AES-GCM with a key derived from the passcode by PBKDF2-SHA-256. */
export const SealedSchema = z.object({
  alg: z.literal("AES-GCM"),
  kdf: z.literal("PBKDF2-SHA-256"),
  iterations: z.number().int().min(600_000).max(10_000_000),
  salt: z.string().max(64),
  iv: z.string().max(32),
  ciphertext: z.string().max(60_000_000),
});
export type Sealed = z.infer<typeof SealedSchema>;

/** A case file someone exported: the case itself, or sealed with its passcode. */
export const CaseFileSchema = z.discriminatedUnion("locked", [
  z.object({ format: z.literal("truetotal-case-file"), version: z.literal(1), locked: z.literal(false), case: SavedCaseSchema }),
  z.object({ format: z.literal("truetotal-case-file"), version: z.literal(1), locked: z.literal(true), sealed: SealedSchema }),
]);
export type CaseFile = z.infer<typeof CaseFileSchema>;
