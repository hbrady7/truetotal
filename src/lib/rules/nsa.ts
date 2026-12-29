/**
 * Shared pieces of the No Surprises Act rules (NSA-01 to NSA-03). The law's
 * balance billing protections apply to group health plans and individual
 * health insurance coverage, which is what "employer_or_marketplace" means here.
 */
import type { NextStep } from "./types";

export const NSA_STEPS: NextStep[] = [
  { kind: "letter", template: "balance-billing-dispute", label: "Create the letter" },
  { kind: "call", script: "no-surprises-help-desk", label: "Call the No Surprises Help Desk" },
];

export const NSA_PLAN_NOTE =
  "This applies to most health plans you get through a job or buy yourself. Medicare, Medicaid, TRICARE, VA health care and the Indian Health Service already protect you from some out-of-network bills in their own ways.";

/** "Your EOB says your share is $X." when we have it. */
export function eobShare(youOweCents: number | undefined, money: (c: number) => string): string {
  return youOweCents === undefined ? "" : ` Your EOB says your share is ${money(youOweCents)}.`;
}
