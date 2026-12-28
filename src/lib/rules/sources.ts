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
} satisfies Record<string, Source>;

/** Modifiers that can bypass an NCCI edit with modifier indicator 1 (NCCI technical guidance, 2026). */
export const NCCI_BYPASS_MODIFIERS = new Set([
  "RT", "LT", "E1", "E2", "E3", "E4", "FA", "F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9",
  "TA", "T1", "T2", "T3", "T4", "T5", "T6", "T7", "T8", "T9", "LC", "LD", "LM", "RC", "RI",
  "24", "25", "27", "57", "58", "59", "78", "79", "91", "XE", "XP", "XS", "XU",
]);

/** Modifiers that mark a repeated or distinct service, which can explain two identical lines. */
export const REPEAT_MODIFIERS = new Set(["76", "77", "91", "59", "XE", "XP", "XS", "XU", "LT", "RT", "50"]);
