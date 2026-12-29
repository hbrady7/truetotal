/**
 * Schema for the state rights data in data/states/<code>.json.
 * Every claim carries official citations (state statutes or state agency
 * sites) with the date checked. Anything we couldn't confirm is "unknown"
 * and is kept out of the product.
 */
import { z } from "zod";

export const STATE_CODES = [
  "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "DC", "FL", "GA", "HI", "ID", "IL", "IN", "IA", "KS",
  "KY", "LA", "ME", "MD", "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NH", "NJ", "NM", "NY", "NC",
  "ND", "OH", "OK", "OR", "PA", "RI", "SC", "SD", "TN", "TX", "UT", "VT", "VA", "WA", "WV", "WI", "WY",
] as const;
export type StateCode = (typeof STATE_CODES)[number];

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const summary = z.string().min(10).max(600);

export const CitationSchema = z.object({
  title: z.string().min(3).max(200),
  /** An official source: a state legislature or statute site, or a state government agency (.gov). */
  url: z.string().url().refine((u) => u.startsWith("https://") || u.startsWith("http://"), "must be a web address"),
  checked: isoDate,
});
export type Citation = z.infer<typeof CitationSchema>;

const cited = <T extends z.ZodRawShape>(shape: T) =>
  z.object({ ...shape, summary, citations: z.array(CitationSchema).max(6) });

const contact = z.object({
  name: z.string().min(3).max(160),
  url: z.string().url(),
  phone: z.string().max(40).nullable(),
  /** false when the page blocked automated access and no one has opened it yet: a person must check it before launch. */
  confirmed: z.boolean().optional(),
});

export const StateDataSchema = z
  .object({
    state: z.enum(STATE_CODES),
    name: z.string().min(4).max(40),
    lastVerified: isoDate,
    surpriseBilling: cited({
      stateLaw: z.enum(["comprehensive", "partial", "none", "unknown"]),
      groundAmbulance: cited({ protected: z.enum(["yes", "partial", "no", "unknown"]) }),
    }),
    charityCare: cited({
      stateLaw: z.enum(["yes", "no", "unknown"]),
      freeCareUpToFplPercent: z.number().int().min(100).max(1000).nullable(),
      discountUpToFplPercent: z.number().int().min(100).max(1000).nullable(),
      appliesTo: z.string().max(200).nullable(),
    }),
    medicalDebt: z.object({
      creditReporting: cited({ status: z.enum(["banned", "limited", "none", "unknown"]) }),
      interestCap: cited({
        status: z.enum(["capped", "none", "unknown"]),
        maxAnnualPercent: z.number().min(0).max(30).nullable(),
      }),
      statuteOfLimitations: cited({
        years: z.number().int().min(1).max(20).nullable(),
        basis: z.string().max(120).nullable(),
      }),
      otherProtections: z.array(cited({ title: z.string().min(3).max(120) })).max(6),
    }),
    facilityFees: cited({ status: z.enum(["limited", "none", "unknown"]) }),
    complaints: z.object({
      insuranceDepartment: contact,
      attorneyGeneral: contact,
      citations: z.array(CitationSchema).max(4),
    }),
  })
  .superRefine((data, ctx) => {
    // A known answer needs at least one citation; "unknown" and "none" may explain without one.
    const needs: [string, string, Citation[]][] = [
      ["surpriseBilling", data.surpriseBilling.stateLaw, data.surpriseBilling.citations],
      ["groundAmbulance", data.surpriseBilling.groundAmbulance.protected, data.surpriseBilling.groundAmbulance.citations],
      ["charityCare", data.charityCare.stateLaw, data.charityCare.citations],
      ["creditReporting", data.medicalDebt.creditReporting.status, data.medicalDebt.creditReporting.citations],
      ["interestCap", data.medicalDebt.interestCap.status, data.medicalDebt.interestCap.citations],
      ["facilityFees", data.facilityFees.status, data.facilityFees.citations],
    ];
    for (const [field, status, citations] of needs) {
      if (status !== "unknown" && status !== "none" && status !== "no" && citations.length === 0) {
        ctx.addIssue({ code: "custom", path: [field], message: `"${status}" needs at least one citation` });
      }
    }
    if (data.medicalDebt.statuteOfLimitations.years !== null && data.medicalDebt.statuteOfLimitations.citations.length === 0) {
      ctx.addIssue({ code: "custom", path: ["statuteOfLimitations"], message: "a number of years needs a citation" });
    }
  });
export type StateData = z.infer<typeof StateDataSchema>;
