/**
 * Model constants and ids with no schema code, so screens that only need a
 * label or a new id don't load the validation library.
 */
export const DOCUMENT_KINDS = [
  "itemized_bill",
  "summary_bill",
  "eob",
  "collection_letter",
  "good_faith_estimate",
  "other",
] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

export const DOCUMENT_KIND_LABELS: Record<DocumentKind, string> = {
  itemized_bill: "Itemized bill",
  summary_bill: "Summary bill",
  eob: "Explanation of Benefits (EOB)",
  collection_letter: "Collection letter",
  good_faith_estimate: "Good Faith Estimate",
  other: "Other document",
};

export const CODE_TYPES = ["cpt", "hcpcs", "revenue", "ndc", "drg", "unknown"] as const;
export type CodeType = (typeof CODE_TYPES)[number];

export const LINE_KINDS = ["charge", "payment", "adjustment"] as const;
export type LineKind = (typeof LINE_KINDS)[number];

export const READ_SOURCES = ["pdf-text", "pdf-ocr", "image-ocr", "claude", "manual", "paste", "sample"] as const;
export type ReadSource = (typeof READ_SOURCES)[number];

export function newId(prefix = "id"): string {
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}_${random}`;
}
