/**
 * Recognizes the kinds of values printed on bills: dates, money, codes,
 * modifiers and quantities.
 */
import { parseDate } from "@/lib/dates";
import { parseMoney } from "@/lib/money";
import type { CodeType } from "@/lib/model";

/** Common CPT/HCPCS modifiers. Two characters, printed after a code. */
export const MODIFIERS = new Set([
  "22", "23", "24", "25", "26", "27", "32", "33", "47", "50", "51", "52", "53", "54", "55", "56", "57",
  "58", "59", "62", "63", "66", "73", "74", "76", "77", "78", "79", "80", "81", "82", "90", "91", "92",
  "93", "95", "96", "97", "99", "AA", "AD", "AI", "AS", "CR", "CS", "CT", "E1", "E2", "E3", "E4", "ET",
  "F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "FA", "FX", "FY", "GA", "GC", "GG", "GN", "GO",
  "GP", "GQ", "GT", "GV", "GW", "GX", "GY", "GZ", "JG", "JW", "JZ", "KX", "LC", "LD", "LM", "LT", "PD",
  "PN", "PO", "Q5", "Q6", "QK", "QS", "QW", "QX", "QY", "QZ", "RC", "RI", "RT", "SA", "SG", "TA", "TB",
  "TC", "T1", "T2", "T3", "T4", "T5", "T6", "T7", "T8", "T9", "XE", "XP", "XS", "XU",
]);

export const CPT_RE = /^\d{4}[0-9FTU]$/;
export const HCPCS_RE = /^[A-V]\d{4}$/;
export const NDC_RE = /^(\d{4,5}-\d{3,4}-\d{1,2}|\d{11})$/;
export const REVENUE_RE = /^0?\d{3}$/;

export type CodeMatch = { code: string; codeType: CodeType; modifiers: string[] };

/** Normalizes a revenue code to four digits ("450" -> "0450"). Returns null if it's not one. */
export function normalizeRevenueCode(text: string): string | null {
  const t = text.trim();
  if (!REVENUE_RE.test(t)) return null;
  const padded = t.padStart(4, "0");
  const n = Number(padded);
  // Revenue codes run 0100-0999 (plus a few administrative ones such as 0001 for totals).
  return n >= 100 && n <= 999 ? padded : null;
}

/**
 * Reads a procedure code with any modifiers attached: "99284", "99284-25",
 * "85025 91", "J1885 JZ", "93000-26-59". Returns null when no code is found.
 */
export function parseCode(text: string): CodeMatch | null {
  const parts = text
    .trim()
    .toUpperCase()
    .split(/[\s\-:]+/)
    .filter(Boolean);
  if (parts.length === 0) return null;
  const first = parts[0]!;
  // NDC numbers contain dashes, so test the whole text first.
  if (NDC_RE.test(text.trim())) return { code: text.trim(), codeType: "ndc", modifiers: [] };
  let codeType: CodeType | null = null;
  if (CPT_RE.test(first)) codeType = "cpt";
  else if (HCPCS_RE.test(first)) codeType = "hcpcs";
  if (!codeType) return null;
  const modifiers: string[] = [];
  for (const part of parts.slice(1)) {
    if (part.length === 2 && MODIFIERS.has(part)) modifiers.push(part);
    else return null;
  }
  return { code: first, codeType, modifiers };
}

export function isModifierList(text: string): string[] | null {
  const parts = text.trim().toUpperCase().split(/[\s,\-]+/).filter(Boolean);
  if (parts.length === 0 || parts.length > 4) return null;
  return parts.every((p) => p.length === 2 && MODIFIERS.has(p)) ? parts : null;
}

export type Token =
  | { kind: "date"; text: string; value: string }
  | { kind: "money"; text: string; value: number }
  | { kind: "number"; text: string; value: number }
  | { kind: "code"; text: string; value: CodeMatch }
  | { kind: "revenue"; text: string; value: string }
  | { kind: "modifiers"; text: string; value: string[] }
  | { kind: "text"; text: string };

/** Money printed with cents ("12.00", "$1,234.56", "(5.00)", "5.00CR"). */
export function strongMoney(text: string): number | null {
  const t = text.trim();
  if (!/\d\.\d{2}(?:\)|-|\s*CR)?$/i.test(t)) return null;
  return parseMoney(t);
}

/** A plain quantity: "1", "12", "1.5", "2.00". */
export function parseQuantity(text: string): number | null {
  const t = text.trim().replace(/^(qty|x)\s*/i, "");
  if (!/^\d{1,5}(\.\d{1,3})?$/.test(t)) return null;
  const value = Number(t);
  return value > 0 ? value : null;
}

/** Classifies one cell of text. Context (the column) decides ambiguous cases later. */
export function classify(text: string, referenceYear?: number): Token {
  const t = text.trim();
  const date = parseDate(t, { referenceYear });
  if (date) return { kind: "date", text: t, value: date };
  const money = strongMoney(t);
  if (money !== null) return { kind: "money", text: t, value: money };
  const code = parseCode(t);
  if (code) return { kind: "code", text: t, value: code };
  const revenue = normalizeRevenueCode(t);
  if (revenue && t.length === 4) return { kind: "revenue", text: t, value: revenue };
  const qty = parseQuantity(t);
  if (qty !== null) return { kind: "number", text: t, value: qty };
  const modifiers = isModifierList(t);
  if (modifiers) return { kind: "modifiers", text: t, value: modifiers };
  return { kind: "text", text: t };
}
