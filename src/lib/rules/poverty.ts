/**
 * HHS poverty guidelines: the yearly income line for a household of a given
 * size. Alaska and Hawaii have their own tables. Financial assistance policies
 * set their limits as a percent of these numbers.
 */
import type { PovertyGuidelines } from "./types";

export function povertyRegion(state?: string): keyof PovertyGuidelines["regions"] {
  if (state === "AK") return "alaska";
  if (state === "HI") return "hawaii";
  return "contiguous";
}

/** The guideline in dollars for a household. Households over 8 add a fixed amount per person. */
export function povertyGuideline(guidelines: PovertyGuidelines, householdSize: number, state?: string): number | undefined {
  if (!Number.isInteger(householdSize) || householdSize < 1) return undefined;
  const region = guidelines.regions[povertyRegion(state)];
  const base = region.base;
  if (householdSize <= base.length) return base[householdSize - 1];
  const last = base[base.length - 1];
  return last === undefined ? undefined : last + (householdSize - base.length) * region.perAdditional;
}

/** Household income as a percent of the poverty guideline, rounded down. */
export function percentOfPoverty(guidelines: PovertyGuidelines, householdSize: number, annualIncomeCents: number, state?: string): number | undefined {
  const line = povertyGuideline(guidelines, householdSize, state);
  if (!line || annualIncomeCents < 0) return undefined;
  return Math.floor((annualIncomeCents / 100 / line) * 100);
}
