/**
 * The standalone rights screeners (C.8): surprise bills, Good Faith Estimate
 * disputes and hospital financial help. Pure functions with the same legal
 * facts and sources as the bill checker's rules (src/lib/rules), so both
 * always say the same thing.
 */
import { addDays } from "@/lib/dates";
import { formatUSD } from "@/lib/money";
import { GFE_DISPUTE_DAYS, GFE_THRESHOLD_CENTS } from "@/lib/rules/gfe-01";
import { NSA_PLAN_NOTE } from "@/lib/rules/nsa";
import { percentOfPoverty, povertyGuideline } from "@/lib/rules/poverty";
import { SOURCES } from "@/lib/rules/sources";
import type { Hospital, NextStep, PovertyGuidelines, Source } from "@/lib/rules/types";
import type { StateData } from "@/lib/states/schema";

export type Verdict = "applies" | "likely" | "may" | "does_not" | "unclear";

export type ScreenResult = {
  verdict: Verdict;
  headline: string;
  points: string[];
  sources: Source[];
  steps: NextStep[];
};

export const NSA_HELP_DESK = "1-800-985-3059";

// --- Surprise bills (No Surprises Act) ---------------------------------------

export type SurpriseAnswers = {
  coverage?: "job_or_marketplace" | "government" | "none" | "not_sure";
  situation?: "emergency" | "in_network_facility" | "air_ambulance" | "ground_ambulance" | "other";
  /** Anesthesia, radiology, lab or pathology, emergency medicine, hospitalist, assistant surgeon, neonatology or intensive care. */
  ancillary?: "yes" | "no" | "not_sure";
  signedConsent?: "yes" | "no" | "not_sure";
};

const NSA_STEPS: NextStep[] = [
  { kind: "letter", template: "balance-billing-dispute", label: "Write a letter to the provider" },
  { kind: "call", script: "no-surprises-help-desk", label: "What to say to the No Surprises Help Desk" },
];

export function screenSurpriseBill(a: SurpriseAnswers, state?: StateData | null): ScreenResult | null {
  if (!a.coverage || !a.situation) return null;
  const owe = "You should owe only what you'd pay in network: your copay, coinsurance and deductible. The provider and your plan settle the rest between themselves.";
  if (a.coverage === "none") {
    return {
      verdict: "does_not",
      headline: "The surprise billing protections are for people with health coverage",
      points: [
        "If you don't have insurance or are paying on your own, you have a different right: a Good Faith Estimate of the cost before scheduled care, and a way to dispute a bill that's $400 or more above it.",
      ],
      sources: [SOURCES.gfeRule, SOURCES.ppdrRule],
      steps: [{ kind: "info", label: "Check a bill against your Good Faith Estimate", href: "/tools/estimate-dispute" }],
    };
  }
  if (a.coverage === "government") {
    return {
      verdict: "does_not",
      headline: "Your coverage has its own protections",
      points: [NSA_PLAN_NOTE, "For example, providers who take Medicare or Medicaid have limits on what they can bill you. Our guides explain them."],
      sources: [SOURCES.nsaRights],
      steps: [{ kind: "info", label: "Read about your rights", href: "/guides" }],
    };
  }
  const unsurePlan = a.coverage === "not_sure";
  const planPoint = unsurePlan ? `This depends on your plan. ${NSA_PLAN_NOTE}` : NSA_PLAN_NOTE;
  switch (a.situation) {
    case "emergency":
      return {
        verdict: unsurePlan ? "likely" : "applies",
        headline: "The No Surprises Act protects emergency care",
        points: [
          owe,
          "This covers emergency care at a hospital emergency room or a freestanding emergency department, whether or not it's in your plan's network. You can't be asked to give up this protection for the emergency care itself.",
          planPoint,
        ],
        sources: [SOURCES.nsaEmergency, SOURCES.nsaRights, SOURCES.nsaHelpDesk],
        steps: NSA_STEPS,
      };
    case "air_ambulance":
      return {
        verdict: unsurePlan ? "likely" : "applies",
        headline: "The No Surprises Act protects air ambulance rides",
        points: [owe, "This covers helicopter and airplane ambulances that are outside your plan's network.", planPoint],
        sources: [SOURCES.nsaAirAmbulance, SOURCES.nsaRights, SOURCES.nsaHelpDesk],
        steps: NSA_STEPS,
      };
    case "in_network_facility": {
      const ancillary = a.ancillary === "yes";
      const consent = a.signedConsent === "yes";
      const verdict: Verdict = ancillary ? (unsurePlan ? "likely" : "applies") : consent ? "may" : "likely";
      return {
        verdict,
        headline:
          verdict === "may"
            ? "The protection may not apply if you signed a valid consent form"
            : "The No Surprises Act protects out-of-network care at an in-network hospital",
        points: [
          owe,
          ancillary
            ? "Some providers can never ask you to give up this protection. They include anesthesia, radiology, labs, emergency doctors, hospitalists and assistant surgeons. Newborn and intensive care doctors too. So it applies even if you signed a form."
            : consent
              ? "Other providers can ask you to give up the protection, but only with a proper form before your care. The form must tell you the cost, and that you can choose an in-network provider. If it wasn't done right, the protection still applies. Ask for a copy of what you signed."
              : "This covers care from an out-of-network provider at a hospital or surgery center in your network. The one exception is if you signed a form before your care that gave up the protection.",
          planPoint,
        ],
        sources: [SOURCES.nsaNonEmergency, SOURCES.nsaRights, SOURCES.nsaHelpDesk],
        steps: NSA_STEPS,
      };
    }
    case "ground_ambulance": {
      const law = state?.surpriseBilling.groundAmbulance;
      const protectedHere = law && (law.protected === "yes" || law.protected === "partial");
      return {
        verdict: protectedHere ? "may" : "does_not",
        headline: protectedHere ? `The federal law doesn't cover ground ambulances, but ${state!.name} law may` : "The federal surprise billing law doesn't cover ground ambulances",
        points: [
          "An out-of-network ambulance company may bill you for the rest of its price unless state law says otherwise.",
          ...(law && state ? [`${state.name}: ${law.summary}`] : ["Add your state to see if state law protects you."]),
          "CMS says ambulance companies may be able to lower a bill or set up a payment plan if you ask.",
        ],
        sources: [SOURCES.groundAmbulancePlan, ...(law?.citations ?? [])],
        steps: [{ kind: "info", label: "Ask about financial help", href: "/tools/financial-help" }],
      };
    }
    default:
      return {
        verdict: "unclear",
        headline: "The No Surprises Act may not cover this",
        points: [
          "The law covers three things: emergency care, out-of-network doctors at in-network hospitals and surgery centers, and air ambulance rides. Other out-of-network care usually isn't covered, like a planned visit to an out-of-network office.",
          `If you're not sure, call the No Surprises Help Desk at ${NSA_HELP_DESK}. It's free.`,
        ],
        sources: [SOURCES.nsaRights, SOURCES.nsaHelpDesk],
        steps: [{ kind: "call", script: "no-surprises-help-desk", label: "What to say to the Help Desk" }],
      };
  }
}

// --- Good Faith Estimate disputes ($400, 120 days) ---------------------------

export type EstimateRow = { provider: string; estimateCents?: number; billedCents?: number };

export type EstimateResult = {
  rows: { provider: string; estimateCents: number; billedCents: number; overCents: number; canDispute: boolean }[];
  /** The last day to start a dispute (120 calendar days after the first bill), if we know the date. */
  deadline?: string;
  late: boolean;
  summaryText: string;
  sources: Source[];
};

export function compareEstimate(rows: EstimateRow[], firstBillDate: string | undefined, today: string): EstimateResult | null {
  const filled = rows.filter((r) => r.estimateCents !== undefined && r.billedCents !== undefined && r.estimateCents >= 0 && r.billedCents >= 0);
  if (filled.length === 0) return null;
  const out = filled.map((r) => {
    const over = r.billedCents! - r.estimateCents!;
    return { provider: r.provider.trim() || "Provider", estimateCents: r.estimateCents!, billedCents: r.billedCents!, overCents: over, canDispute: over >= GFE_THRESHOLD_CENTS };
  });
  const deadline = firstBillDate ? addDays(firstBillDate, GFE_DISPUTE_DAYS) : undefined;
  const late = Boolean(deadline && today > deadline);
  const lines = out.map((r) => `${r.provider}: estimate ${formatUSD(r.estimateCents)}, billed ${formatUSD(r.billedCents)}, difference ${formatUSD(r.overCents)}${r.canDispute ? " (at least $400 more: can be disputed)" : ""}.`);
  const summaryText = [
    "Good Faith Estimate dispute summary",
    ...lines,
    firstBillDate ? `First bill received: ${firstBillDate}. Last day to start a dispute: ${deadline}.` : "First bill date: (add the date you got the first bill).",
    "Dispute process: Patient-Provider Dispute Resolution (45 CFR 149.620), $25 fee.",
  ].join("\n");
  return { rows: out, deadline, late, summaryText, sources: [SOURCES.gfeRule, SOURCES.ppdrRule, SOURCES.ppdrConsumer] };
}

// --- Hospital financial help ---------------------------------------------------

export type FinancialAnswers = { householdSize?: number; annualIncomeCents?: number; state?: string };

export type FinancialResult = {
  percent?: number;
  guidelineCents?: number;
  year?: number;
  nonprofit?: boolean;
  stateLaw?: { summary: string; freeUpTo: number | null; discountUpTo: number | null; appliesTo: string | null; withinFree: boolean; withinDiscount: boolean; citations: Source[] };
  points: string[];
  sources: Source[];
  steps: NextStep[];
};

export function screenFinancialHelp(a: FinancialAnswers, poverty: PovertyGuidelines | null, state: StateData | null, hospital: Hospital | null): FinancialResult {
  const points: string[] = [];
  const sources: Source[] = [SOURCES.fapPolicy, SOURCES.fapApplicationPeriod, SOURCES.fapCollections];
  let percent: number | undefined;
  let guidelineCents: number | undefined;
  if (poverty && a.householdSize && a.annualIncomeCents !== undefined) {
    percent = percentOfPoverty(poverty, a.householdSize, a.annualIncomeCents, a.state);
    const dollars = povertyGuideline(poverty, a.householdSize, a.state);
    guidelineCents = dollars === undefined ? undefined : dollars * 100;
    if (percent !== undefined && guidelineCents !== undefined) {
      points.push(`Your household income is about ${percent}% of the ${poverty.year} federal poverty guideline (${formatUSD(guidelineCents).replace(/\.00$/, "")} a year for a household of ${a.householdSize}). Hospitals use this to decide who gets help.`);
      sources.push(SOURCES.povertyGuidelines);
    }
  }
  const nonprofit = hospital ? hospital.ownership === "np" : undefined;
  if (hospital && nonprofit) {
    points.push(`Medicare's list of hospitals shows ${hospital.name} as a nonprofit hospital. It must have a written policy to help people pay for emergency and other needed care. It must take applications for at least 240 days after the first bill it sends after your care.`);
  } else if (hospital) {
    points.push(`Medicare's list of hospitals doesn't show ${hospital.name} as a nonprofit, so the federal rules for nonprofits may not apply. Other hospitals may still help people pay. Ask for their policy.`);
  } else {
    points.push("Nonprofit hospitals must have a written policy to help people pay. They must take applications for at least 240 days after the first bill they send after your care. Pick your hospital to see if it's a nonprofit hospital.");
  }
  points.push("When you apply, a nonprofit hospital must stop serious steps to collect until it decides. These include credit reporting and lawsuits. Each hospital sets its own income limits. Ask for the policy and the form, even if you're not sure you qualify.");
  let stateLaw: FinancialResult["stateLaw"];
  const law = state?.charityCare;
  if (state && law && law.stateLaw === "yes") {
    const free = law.freeCareUpToFplPercent;
    const discount = law.discountUpToFplPercent;
    stateLaw = {
      summary: law.summary,
      freeUpTo: free,
      discountUpTo: discount,
      appliesTo: law.appliesTo,
      withinFree: percent !== undefined && free !== null && percent <= free,
      withinDiscount: percent !== undefined && discount !== null && percent <= discount,
      citations: law.citations,
    };
  }
  if (percent !== undefined && percent <= 200) {
    // Same wording as FAP-01: the retroactive period shortens for applications from January 1, 2027.
    points.push(
      "At this income you may also qualify for Medicaid. If you qualify, it can pay for care from up to 3 months before the month you apply. If you apply on or after January 1, 2027, it's 1 month for adults in Medicaid expansion. It's 2 months for most others. Ask the hospital's financial counselor or your state Medicaid office.",
    );
    sources.push(SOURCES.medicaidRetroactive, SOURCES.medicaidRetroactive2027);
  }
  return {
    percent,
    guidelineCents,
    year: poverty?.year,
    nonprofit,
    stateLaw,
    points,
    sources,
    steps: [{ kind: "letter", template: "financial-assistance", label: "Write a cover letter for your application" }],
  };
}
