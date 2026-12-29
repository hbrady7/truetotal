/**
 * Every value a letter or script can use, with the label people see when they
 * fill it in. "you" values are typed by the person (we never take a name or
 * address from the bill); "bill" values start from what we read and can be
 * edited; "auto" values are worked out from the bill and findings.
 */

export type FieldSource = "you" | "bill" | "auto";

export type FieldInfo = {
  label: string;
  source: FieldSource;
  help?: string;
  multiline?: boolean;
  /** Money in cents, typed as dollars. */
  money?: boolean;
  /** An ISO date. */
  date?: boolean;
};

export const FIELDS = {
  senderName: { label: "Your full name", source: "you" },
  senderAddress: { label: "Your mailing address", source: "you", multiline: true },
  senderPhone: { label: "Your phone number (optional)", source: "you" },
  senderEmail: { label: "Your email (optional)", source: "you" },
  patientName: { label: "Patient's name, if it isn't you (optional)", source: "you" },
  recipientName: { label: "Send to", source: "bill", help: "Who the letter is for, as printed on the bill or notice." },
  recipientAddress: { label: "Their mailing address", source: "you", multiline: true, help: "Use the address printed for questions or disputes, not the payment address." },
  providerName: { label: "Hospital or provider", source: "bill" },
  accountNumber: { label: "Account number", source: "bill" },
  serviceDates: { label: "Date or dates of service", source: "bill" },
  amountDue: { label: "Amount the bill asks for", source: "bill", money: true },
  insurerName: { label: "Your health plan", source: "bill" },
  memberId: { label: "Your member ID (from your insurance card)", source: "you" },
  claimNumber: { label: "Claim number (from the EOB or denial notice)", source: "bill" },
  denialDate: { label: "Date on the denial notice", source: "bill", date: true },
  reason: { label: "Why the claim should be paid", source: "you", multiline: true, help: "In your own words. For example: the doctor says it was medically necessary, or the code on the claim was wrong." },
  collectorName: { label: "Collection agency", source: "you" },
  referenceNumber: { label: "The collector's reference number", source: "you" },
  bureauName: { label: "Credit bureau", source: "you", help: "Equifax, Experian or TransUnion. Send a separate letter to each one that shows the debt." },
  paymentOffer: { label: "Monthly payment you can afford (optional)", source: "you", money: true },
  eobOwe: { label: "What the EOB says you owe", source: "bill", money: true },
  estimate: { label: "Good Faith Estimate total", source: "bill", money: true },
  billed: { label: "Total charges on the bill", source: "bill", money: true },
  firstBillDate: { label: "Date you got the first bill", source: "bill", date: true },
} satisfies Record<string, FieldInfo>;

export type FieldKey = keyof typeof FIELDS;

export function isFieldKey(key: string): key is FieldKey {
  return key in FIELDS;
}

/** Yes/no facts a letter can include, with the wording people see next to the checkbox. */
export const FLAGS = {
  nsaEmergency: "It was emergency care from a provider outside my plan's network",
  nsaFacility: "A provider outside my network treated me at an in-network hospital or surgery center",
  ancillary: "It was anesthesia, radiology, lab work, emergency care or similar",
  nsaAir: "It was an air ambulance outside my network",
  medicaid: "I had Medicaid",
  qmb: "I'm in the QMB program",
  nonprofit: "The hospital is a nonprofit",
  applying: "I applied for financial help and I'm waiting to hear",
  disputing: "I'm disputing charges on the bill",
  collector: "A collection agency is collecting this debt",
} as const;

export type FlagKey = keyof typeof FLAGS;

export function isFlagKey(key: string): key is FlagKey {
  return key in FLAGS;
}

/** Lists a letter can include, and how to ask for them when there's no checked bill. */
export const LISTS = {
  findings: { label: "Charges that look wrong", help: "One per line, for example: CBC blood test listed twice on Oct 14, $186" },
  creditReasons: { label: "Why it shouldn't be on your report", help: "One reason per line, for example: The bill was paid in full in March." },
} as const;

export type ListKey = keyof typeof LISTS;

export function isListKey(key: string): key is ListKey {
  return key in LISTS;
}
