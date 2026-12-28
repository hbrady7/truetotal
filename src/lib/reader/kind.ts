import type { DocumentKind } from "@/lib/model";
import type { Row } from "./types";

/** Guesses what kind of document this is from its wording and how many lines it has. */
export function detectKind(rows: Row[], lineCount: number, codedLineCount: number, hasTable = false): DocumentKind {
  const text = rows.map((r) => r.text).join("\n").toLowerCase();
  if (/explanation\s+of\s+benefits|this\s+is\s+not\s+a\s+bill/.test(text)) return "eob";
  if (/good\s+faith\s+estimate/.test(text)) return "good_faith_estimate";
  if (/debt\s+collector|attempt\s+to\s+collect\s+a\s+debt|collection\s+agency|placed\s+(with\s+us\s+)?for\s+collection/.test(text)) {
    return "collection_letter";
  }
  if ((hasTable && lineCount >= 1) || codedLineCount >= 2 || lineCount >= 4) return "itemized_bill";
  if (/amount\s+due|balance\s+due|please\s+pay|total\s+charges|patient\s+balance|you\s+owe/.test(text)) return "summary_bill";
  return "other";
}
