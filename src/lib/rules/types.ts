/**
 * Shapes for the rules engine. Rules are pure functions: a case and static
 * data in, findings out. They run in the browser and in Node tests.
 */
import type { BillLine, CaseDocument } from "@/lib/model";
import type { Cents } from "@/lib/money";
import type { StateData } from "@/lib/states/schema";

/** How sure we are. Only the first two ever count toward possible savings. */
export type Confidence = "likely_mistake" | "worth_asking" | "your_rights" | "good_to_know" | "next_step";

export const CONFIDENCE_LABELS: Record<Confidence, string> = {
  likely_mistake: "Likely mistake",
  worth_asking: "Worth asking about",
  your_rights: "Your rights",
  good_to_know: "Good to know",
  next_step: "Next step",
};

export type Source = {
  title: string;
  url: string;
  /** ISO date we last confirmed the source says what we rely on. */
  checked: string;
};

export type NextStep =
  | { kind: "letter"; template: string; label: string }
  | { kind: "call"; script: string; label: string }
  | { kind: "info"; label: string; href: string };

export type Finding = {
  /** Stable id: rule id plus the evidence, so re-running gives the same id. */
  id: string;
  ruleId: string;
  ruleVersion: string;
  /** Data versions the rule used, e.g. "ncci-ptp 2027q1". */
  dataVersions: string[];
  title: string;
  /** What we saw, in plain words. */
  summary: string;
  /** Why it matters. */
  why: string;
  confidence: Confidence;
  /** How sure we are and why. */
  confidenceReason: string;
  evidence: { docId: string; lineIds: string[] }[];
  /** Possible savings, split by line so a line is never counted twice. */
  impactByLine: Record<string, Cents>;
  /** Savings not tied to one line (e.g. a balance that's too high). */
  impactOtherCents: Cents;
  /**
   * Findings that are about the same money share a scope (e.g. "doc_1:balance"):
   * only the largest one counts, so the same dollars are never added twice.
   */
  impactScope?: string;
  impactExplanation: string;
  sources: Source[];
  nextSteps: NextStep[];
  deadline?: { date: string; label: string; basis: string };
};

export type Setting = "inpatient" | "outpatient_hospital" | "professional" | "unknown";

export type YesNo = "yes" | "no" | "not_sure";

export type Coverage =
  | "none"
  | "employer_or_marketplace"
  | "original_medicare"
  | "medicare_advantage"
  | "medicaid"
  | "dual"
  | "other"
  | "not_sure";

export type AssistanceStatus = "not_applied" | "pending" | "approved" | "denied";

/** What the person told us. Everything is optional and stays on their device. */
export type Answers = {
  /** Coverage on the date of service ("none" means uninsured or paying without insurance). */
  coverage?: Coverage;
  emergency?: YesNo;
  /** Was the provider who sent the bill in the plan's network? */
  providerInNetwork?: YesNo;
  /** Was the hospital or surgery center where the care happened in the plan's network? */
  facilityInNetwork?: YesNo;
  gotGoodFaithEstimate?: YesNo;
  /** The estimate's total for this provider. */
  goodFaithEstimateCents?: number;
  /** Was the care scheduled at least 3 business days ahead? */
  scheduledAhead?: YesNo;
  /** What the EOB says the person owes, when they type it instead of adding the EOB. */
  eobYouOweCents?: number;
  claimDenied?: YesNo;
  /** Date on the denial notice. */
  denialDate?: string;
  /** In the Qualified Medicare Beneficiary (QMB) program. */
  qmb?: YesNo;
  zip?: string;
  /** When the person got the first bill for this care. */
  firstBillDate?: string;
  inCollections?: YesNo;
  onCreditReport?: YesNo;
  /** The last payment on the bill, or when it was first due, for time limits to sue. */
  lastPaymentDate?: string;
  householdSize?: number;
  annualIncomeCents?: number;
  /** The hospital the person picked from CMS's list (CMS certification number and state). */
  hospital?: { ccn: string; state: string };
  assistance?: AssistanceStatus;
  /** Payments the person says they made that the bill should show. */
  paymentsMadeCents?: number;
  /** Posted cash prices the person looked up, by bill line id. */
  cashPrices?: Record<string, number>;
};

export type CheckCase = {
  documents: CaseDocument[];
  answers: Answers;
};

/** One NCCI edit as stored in our data. */
export type NcciEdit = {
  column2: string;
  modifierAllowed: boolean;
  effective?: string;
  deleted?: string;
  rationale: string;
};

export type MueEntry = { max: number; indicator: 1 | 2 | 3; rationale: string };

export type HospitalOwnership = "np" | "gov" | "fed" | "prop" | "phys" | "tribal" | "other";

/** A hospital from CMS's Hospital General Information file. */
export type Hospital = {
  ccn: string;
  name: string;
  city: string;
  zip: string;
  ownership: HospitalOwnership;
  type: string;
  emergency: boolean;
  state: string;
};

export type PovertyRegion = { base: number[]; perAdditional: number };
export type PovertyGuidelines = { year: number; regions: { contiguous: PovertyRegion; alaska: PovertyRegion; hawaii: PovertyRegion } };

/** Data the rules can use, already loaded for the codes in this case. */
export type RuleData = {
  versions: Record<string, string>;
  mue?: (code: string, setting: Setting) => MueEntry | undefined;
  ncci?: (column1: string, setting: Setting) => NcciEdit[] | undefined;
  /** HCPCS Level II code validity on a date: true/false, or undefined when unknown. */
  hcpcsValidOn?: (code: string, date: string) => boolean | undefined;
  /** CPT/HCPCS codes Medicare lists for a year (from the fee schedules). */
  knownCode?: (code: string, year: number) => boolean | undefined;
  /** Medicare's price for a line, for context only. `local` is true when it used the person's ZIP code. */
  medicarePrice?: (line: BillLine, setting: Setting, zip?: string) => { cents: Cents; basis: string; source: string; local?: boolean } | undefined;
  /** The person's state (from their ZIP code) and our researched state rights, when we have them. */
  state?: { code: string; data: StateData | null };
  /** The hospital the person picked. */
  hospital?: Hospital;
  poverty?: PovertyGuidelines;
};

export type RuleContext = {
  case: CheckCase;
  data: RuleData;
  today: string;
};

export type Rule = {
  id: string;
  version: string;
  title: string;
  run(ctx: RuleContext): Finding[];
};
