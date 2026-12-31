/**
 * Official sources the rules rely on, with the date each was last confirmed
 * to say what we use it for. Rechecked at every data refresh (B.9).
 */
import type { Source } from "./types";

const CHECKED = "2026-12-28";

export const SOURCES = {
  billErrors: {
    title: "CMS: Check your medical bill for errors",
    url: "https://www.cms.gov/medical-bill-rights/help/guides/bill-errors",
    checked: CHECKED,
  },
  readBill: {
    title: "CMS: How to read your medical bill",
    url: "https://www.cms.gov/medical-bill-rights/help/guides/how-to-read-bill",
    checked: CHECKED,
  },
  mue: {
    title: "CMS: Medicare NCCI Medically Unlikely Edits",
    url: "https://www.cms.gov/medicare/coding-billing/national-correct-coding-initiative-ncci-edits/medicare-ncci-medically-unlikely-edits",
    checked: CHECKED,
  },
  ncciTools: {
    title: "CMS Medicare Learning Network: How to use the Medicare NCCI tools (MLN901346)",
    url: "https://www.cms.gov/outreach-and-education/medicare-learning-network-mln/mlnproducts/downloads/how-to-use-ncci-tools.pdf",
    checked: CHECKED,
  },
  ptp: {
    title: "CMS: Medicare NCCI procedure-to-procedure (PTP) edits",
    url: "https://www.cms.gov/medicare/coding-billing/national-correct-coding-initiative-ncci-edits/medicare-ncci-procedure-procedure-ptp-edits",
    checked: CHECKED,
  },
  ncciGuidance: {
    title: "CMS: NCCI technical guidance manual (edit dates, modifier indicators, NCCI-associated modifiers)",
    url: "https://www.cms.gov/files/document/2026-medicaid-ncci-technical-guidance-manual-02282026.pdf",
    checked: CHECKED,
  },
  hcpcs: {
    title: "CMS: HCPCS quarterly update",
    url: "https://www.cms.gov/medicare/coding-billing/healthcare-common-procedure-system/quarterly-update",
    checked: CHECKED,
  },
  pfs: {
    title: "CMS: Physician Fee Schedule relative value files",
    url: "https://www.cms.gov/medicare/payment/fee-schedules/physician/pfs-relative-value-files",
    checked: CHECKED,
  },
  inpatientDays: {
    title: "Medicare Benefit Policy Manual, Chapter 3, §20.1 Counting Inpatient Days",
    url: "https://www.cms.gov/regulations-and-guidance/guidance/manuals/downloads/bp102c03pdf.pdf",
    checked: CHECKED,
  },
  opps: {
    title: "CMS: Hospital outpatient payment rates (OPPS Addendum B)",
    url: "https://www.cms.gov/medicare/payment/prospective-payment-systems/hospital-outpatient/addendum-a-b-updates",
    checked: CHECKED,
  },
  clfs: {
    title: "CMS: Clinical Laboratory Fee Schedule files",
    url: "https://www.cms.gov/medicare/payment/fee-schedules/clinical-laboratory-fee-schedule-clfs/files",
    checked: CHECKED,
  },
  asp: {
    title: "CMS: Medicare Part B drug payment limits (ASP pricing files)",
    url: "https://www.cms.gov/medicare/payment/part-b-drugs/asp-pricing-files",
    checked: CHECKED,
  },
  gfeRule: {
    title: "45 CFR 149.610 — Good faith estimates for uninsured (or self-pay) individuals",
    url: "https://www.ecfr.gov/current/title-45/section-149.610",
    checked: CHECKED,
  },
  ppdrRule: {
    title: "45 CFR 149.620 — Patient-provider dispute resolution ($400 and 120 calendar days)",
    url: "https://www.ecfr.gov/current/title-45/section-149.620",
    checked: CHECKED,
  },
  ppdrConsumer: {
    title: "CMS: Dispute a medical bill (the $25 dispute fee)",
    url: "https://www.cms.gov/medical-bill-rights/help/dispute-a-bill",
    checked: CHECKED,
  },
  nsaEmergency: {
    title: "45 CFR 149.410 — Balance billing in cases of emergency services",
    url: "https://www.ecfr.gov/current/title-45/section-149.410",
    checked: CHECKED,
  },
  nsaNonEmergency: {
    title: "45 CFR 149.420 — Balance billing for non-emergency services by nonparticipating providers at participating facilities",
    url: "https://www.ecfr.gov/current/title-45/section-149.420",
    checked: CHECKED,
  },
  nsaAirAmbulance: {
    title: "45 CFR 149.440 — Balance billing in cases of air ambulance services",
    url: "https://www.ecfr.gov/current/title-45/section-149.440",
    checked: CHECKED,
  },
  nsaHelpDesk: {
    title: "CMS No Surprises Help Desk, 1-800-985-3059",
    url: "https://www.cms.gov/nosurprises/consumers/understanding-costs-in-advance",
    checked: CHECKED,
  },
  appealsInternal: {
    title: "29 CFR 2560.503-1(h)(3)(i) — at least 180 days to appeal a denial (applied to all plans by 45 CFR 147.136)",
    url: "https://www.ecfr.gov/current/title-29/section-2560.503-1",
    checked: CHECKED,
  },
  appealsExternal: {
    title: "45 CFR 147.136 — Internal claims and appeals and external review (at least four months to request external review)",
    url: "https://www.ecfr.gov/current/title-45/section-147.136",
    checked: CHECKED,
  },
  medicareRedetermination: {
    title: "42 CFR 405.942 — 120 days to request a Medicare redetermination",
    url: "https://www.ecfr.gov/current/title-42/section-405.942",
    checked: CHECKED,
  },
  medicareAdvantageReconsideration: {
    title: "42 CFR 422.582 — 60 days to ask a Medicare Advantage plan to reconsider",
    url: "https://www.ecfr.gov/current/title-42/section-422.582",
    checked: CHECKED,
  },
  nonParticipatingFee: {
    title: "42 CFR 414.20(b) — A non-participating doctor's fee schedule amount is 95% of the regular amount",
    url: "https://www.ecfr.gov/current/title-42/section-414.20",
    checked: CHECKED,
  },
  limitingCharge: {
    title: "42 CFR 414.48 — Limits on actual charges of nonparticipating suppliers (115% limiting charge)",
    url: "https://www.ecfr.gov/current/title-42/section-414.48",
    checked: CHECKED,
  },
  medicaidPaymentInFull: {
    title: "42 CFR 447.15 — Acceptance of state payment as payment in full",
    url: "https://www.ecfr.gov/current/title-42/section-447.15",
    checked: CHECKED,
  },
  medicaidRetroactive: {
    title: "42 CFR 435.915 — Effective date (retroactive Medicaid coverage)",
    url: "https://www.ecfr.gov/current/title-42/section-435.915",
    checked: CHECKED,
  },
  medicaidRetroactive2027: {
    title: "CMS Informational Bulletin, November 18, 2026: P.L. 119-21 section 71112 (retroactive Medicaid coverage for applications from January 1, 2027)",
    url: "https://www.medicaid.gov/federal-policy-guidance/downloads/cib111826.pdf",
    checked: CHECKED,
  },
  medicaidManagedCareAppeal: {
    title: "42 CFR 438.402(c)(2)(ii) — 60 days to appeal to a Medicaid managed care plan",
    url: "https://www.ecfr.gov/current/title-42/section-438.402",
    checked: CHECKED,
  },
  medicaidFairHearing: {
    title: "42 CFR 431.221(d) — Medicaid fair hearing requests (no more than 90 days allowed)",
    url: "https://www.ecfr.gov/current/title-42/section-431.221",
    checked: CHECKED,
  },
  qmb: {
    title: "CMS: Qualified Medicare Beneficiary (QMB) program and the ban on billing QMBs for Medicare cost sharing",
    url: "https://www.cms.gov/medicare/medicaid-coordination/about/qualified-medicare-beneficiary-program",
    checked: CHECKED,
  },
  nsaRights: {
    title: "CMS: Know your rights with insurance (No Surprises Act protections and the ground ambulance exception)",
    url: "https://www.cms.gov/medical-bill-rights/know-your-rights/using-insurance",
    checked: CHECKED,
  },
  groundAmbulancePlan: {
    title: "CMS: Action plan for a ground ambulance bill",
    url: "https://www.cms.gov/medical-bill-rights/help/plan/insurance-ground-ambulance-bill",
    checked: CHECKED,
  },
  cashPrice: {
    title: "45 CFR 180.20 — Definition of a hospital's discounted cash price",
    url: "https://www.ecfr.gov/current/title-45/section-180.20",
    checked: CHECKED,
  },
  standardCharges: {
    title: "45 CFR 180.50 — Hospitals must post their standard charges, including discounted cash prices",
    url: "https://www.ecfr.gov/current/title-45/section-180.50",
    checked: CHECKED,
  },
  creditBureauPolicy: {
    title: "CFPB (archived blog): paid medical debt, medical collections under $500 and those less than a year old are no longer on credit reports",
    url: "https://www.consumerfinance.gov/archive/blog/medical-debt-anything-already-paid-or-under-500-should-no-longer-be-on-your-credit-report/",
    checked: CHECKED,
  },
  timeBarredDebt: {
    title: "12 CFR 1006.26(b) — Debt collectors can't sue or threaten to sue on time-barred debt",
    url: "https://www.ecfr.gov/current/title-12/section-1006.26",
    checked: CHECKED,
  },
  hospitalGeneralInfo: {
    title: "CMS Provider Data Catalog: Hospital General Information (ownership type)",
    url: "https://data.cms.gov/provider-data/dataset/xubh-q36u",
    checked: CHECKED,
  },
  fapPolicy: {
    title: "26 CFR 1.501(r)-4 — Nonprofit hospitals must have a written financial assistance policy",
    url: "https://www.ecfr.gov/current/title-26/section-1.501(r)-4",
    checked: CHECKED,
  },
  fapApplicationPeriod: {
    title: "26 CFR 1.501(r)-1(b)(3) — Financial assistance application period (at least 240 days)",
    url: "https://www.ecfr.gov/current/title-26/section-1.501(r)-1",
    checked: CHECKED,
  },
  fapAgb: {
    title: "26 CFR 1.501(r)-5 — Limits on charges for people eligible for financial assistance",
    url: "https://www.ecfr.gov/current/title-26/section-1.501(r)-5",
    checked: CHECKED,
  },
  fapCollections: {
    title: "26 CFR 1.501(r)-6 — Billing and collections (120 days before extraordinary collection actions; suspending them while an application is pending)",
    url: "https://www.ecfr.gov/current/title-26/section-1.501(r)-6",
    checked: CHECKED,
  },
  povertyGuidelines: {
    title: "HHS poverty guidelines (2026)",
    url: "https://aspe.hhs.gov/topics/poverty-economic-mobility/poverty-guidelines",
    checked: CHECKED,
  },
  medicalDebtRuleVacated: {
    title: "CFPB: Regulation V medical debt rule (vacated July 11, 2025)",
    url: "https://www.consumerfinance.gov/rules-policy/final-rules/consumer-reporting-regulation-v/",
    checked: CHECKED,
  },
  fcraPreemption2025: {
    title: "CFPB interpretive rule, October 28, 2025: Fair Credit Reporting Act; preemption of state laws (Federal Register 2025-19671)",
    url: "https://www.federalregister.gov/documents/2025/10/28/2025-19671/fair-credit-reporting-act-preemption-of-state-laws",
    checked: CHECKED,
  },
  hipaaAccess: {
    title: "45 CFR 164.524 — Access of individuals to protected health information (30 days)",
    url: "https://www.ecfr.gov/current/title-45/section-164.524",
    checked: CHECKED,
  },
  debtValidation: {
    title: "12 CFR 1006.34 — Notice for validation of debts (Regulation F)",
    url: "https://www.ecfr.gov/current/title-12/section-1006.34",
    checked: CHECKED,
  },
  creditReportDispute: {
    title: "CFPB: How do I dispute an error on my credit report?",
    url: "https://www.consumerfinance.gov/ask-cfpb/how-do-i-dispute-an-error-on-my-credit-report-en-314/",
    checked: "2026-12-29",
  },
  insuranceRights: {
    title: "CMS: Know your rights with insurance",
    url: "https://www.cms.gov/medical-bill-rights/know-your-rights/using-insurance",
    checked: CHECKED,
  },
} satisfies Record<string, Source>;

/** Modifiers that can bypass an NCCI edit with modifier indicator 1 (NCCI technical guidance, 2026). */
export const NCCI_BYPASS_MODIFIERS = new Set([
  "RT", "LT", "E1", "E2", "E3", "E4", "FA", "F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9",
  "TA", "T1", "T2", "T3", "T4", "T5", "T6", "T7", "T8", "T9", "LC", "LD", "LM", "RC", "RI",
  "24", "25", "27", "57", "58", "59", "78", "79", "91", "XE", "XP", "XS", "XU",
]);

/** Modifiers that mark a repeated or distinct service, which can explain two identical lines. */
export const REPEAT_MODIFIERS = new Set(["76", "77", "91", "59", "XE", "XP", "XS", "XU", "LT", "RT", "50"]);
