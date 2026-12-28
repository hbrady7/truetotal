/**
 * Shapes for the rules engine. Rules are pure functions: a case and static
 * data in, findings out. They run in the browser and in Node tests.
 */
import type { BillLine, CaseDocument } from "@/lib/model";
import type { Cents } from "@/lib/money";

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
  /** Savings not tied to one line (e.g. a total that doesn't add up). */
  impactOtherCents: Cents;
  impactExplanation: string;
  sources: Source[];
  nextSteps: NextStep[];
  deadline?: { date: string; label: string; basis: string };
};

export type Setting = "inpatient" | "outpatient_hospital" | "professional" | "unknown";

export type Answers = {
  coverage?:
    | "none"
    | "employer_or_marketplace"
    | "original_medicare"
    | "medicare_advantage"
    | "medicaid"
    | "dual"
    | "other"
    | "not_sure";
  emergency?: boolean;
  inNetwork?: boolean | "not_sure";
  gotGoodFaithEstimate?: boolean;
  zip?: string;
  firstBillDate?: string;
  inCollections?: boolean;
  onCreditReport?: boolean;
  householdSize?: number;
  annualIncomeCents?: number;
  /** Payments the person says they made that the bill should show. */
  paymentsMadeCents?: number;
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

/** Data the rules can use, already loaded for the codes in this case. */
export type RuleData = {
  versions: Record<string, string>;
  mue?: (code: string, setting: Setting) => MueEntry | undefined;
  ncci?: (column1: string, setting: Setting) => NcciEdit[] | undefined;
  /** HCPCS Level II code validity on a date: true/false, or undefined when unknown. */
  hcpcsValidOn?: (code: string, date: string) => boolean | undefined;
  /** CPT/HCPCS codes Medicare lists for a year (from the fee schedules). */
  knownCode?: (code: string, year: number) => boolean | undefined;
  /** Medicare's price for a line, for context only. */
  medicarePrice?: (line: BillLine, setting: Setting, zip?: string) => { cents: Cents; basis: string; source: string } | undefined;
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
