/**
 * Checks that a bill's lines add up to its totals, and that the amount due is
 * the charges minus payments and adjustments. Shown on the review step and
 * used by rule MATH-01.
 */
import type { CaseDocument } from "@/lib/model";
import { sumCents, type Cents } from "@/lib/money";

/** Differences of a few cents are rounding, not mistakes. */
export const ROUNDING_TOLERANCE_CENTS = 5;

export type TotalsCheck = {
  lineCount: number;
  lineChargesCents: Cents;
  lineCreditsCents: Cents;
  statedChargesCents?: Cents;
  /** Lines vs the stated total charges. Undefined when the bill shows no total. */
  chargesMatch?: boolean;
  chargesDifferenceCents?: Cents;
  /** What the amount due should be: charges minus payments and adjustments. */
  expectedDueCents?: Cents;
  statedDueCents?: Cents;
  dueMatch?: boolean;
  dueDifferenceCents?: Cents;
};

export function checkTotals(doc: CaseDocument): TotalsCheck {
  const charges = doc.lines.filter((l) => l.kind === "charge");
  const credits = doc.lines.filter((l) => l.kind !== "charge");
  const lineChargesCents = sumCents(charges.map((l) => l.amountCents));
  const lineCreditsCents = sumCents(credits.map((l) => l.amountCents));
  const totals = doc.header.totals;
  const result: TotalsCheck = { lineCount: doc.lines.length, lineChargesCents, lineCreditsCents };

  if (totals.chargesCents !== undefined && charges.length > 0) {
    result.statedChargesCents = totals.chargesCents;
    result.chargesDifferenceCents = lineChargesCents - totals.chargesCents;
    result.chargesMatch = Math.abs(result.chargesDifferenceCents) <= ROUNDING_TOLERANCE_CENTS;
  }

  if (totals.amountDueCents !== undefined) {
    const baseCharges = totals.chargesCents ?? (charges.length > 0 ? lineChargesCents : undefined);
    if (baseCharges !== undefined) {
      const statedCredits = [totals.insurancePaymentsCents, totals.adjustmentsCents, totals.patientPaymentsCents].filter(
        (v): v is number => v !== undefined,
      );
      // Use the totals box when it lists credits; otherwise the payment lines in the detail.
      const creditTotal = statedCredits.length > 0 ? sumCents(statedCredits.map((v) => -Math.abs(v))) : lineCreditsCents;
      result.expectedDueCents = baseCharges + creditTotal;
      result.statedDueCents = totals.amountDueCents;
      result.dueDifferenceCents = totals.amountDueCents - result.expectedDueCents;
      result.dueMatch = Math.abs(result.dueDifferenceCents) <= ROUNDING_TOLERANCE_CENTS;
    }
  }
  return result;
}
