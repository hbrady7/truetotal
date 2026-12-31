/**
 * What the browser may send to the Claude routes. Checked on the server
 * before anything reaches the API.
 */
import { z } from "zod";
import { MAX_PAGES } from "./limits";

const base64 = z.string().regex(/^[A-Za-z0-9+/]+={0,2}$/);

export const ReadRequestSchema = z.object({
  pages: z
    .array(
      z.discriminatedUnion("type", [
        z.object({ type: z.literal("image"), mediaType: z.enum(["image/jpeg", "image/png", "image/webp"]), data: base64 }),
        z.object({ type: z.literal("text"), text: z.string().min(1).max(60_000) }),
      ]),
    )
    .min(1)
    .max(MAX_PAGES),
});
export type ReadRequest = z.infer<typeof ReadRequestSchema>;

const shortText = z.string().max(300);

export const SummaryRequestSchema = z.object({
  provider: shortText.optional(),
  documentKinds: z.array(z.string().max(40)).max(10),
  serviceDates: shortText.optional(),
  totals: z.object({ chargesCents: z.number().int().optional(), amountDueCents: z.number().int().optional() }),
  findings: z
    .array(
      z.object({
        title: shortText,
        confidence: z.string().max(40),
        amountCents: z.number().int().optional(),
        nextStep: shortText.optional(),
      }),
    )
    .max(40),
  possibleSavingsCents: z.number().int(),
});
export type SummaryRequest = z.infer<typeof SummaryRequestSchema>;

/** What the routes answer when Claude can't help, so the browser falls back. */
export type UnavailableResponse = { error: "reader_unavailable" | "bad_request" | "forbidden" | "busy" };
