/**
 * Fixes for the most common OCR mistakes on bills. Each repair is narrow, and
 * a repaired value is marked as less certain so the person checks it.
 */

/** Numbers with letters OCR confuses for digits: "1,9O3.0O" -> "1,903.00". Only words that are clearly numbers. */
export function repairNumberWord(word: string): string {
  const digits = (word.match(/\d/g) ?? []).length;
  if (digits < 2 || !/^[$(]?[\dOoIlS,.]+[)]?(?:CR|-)?$/.test(word)) return word;
  if (!/[OoIlS]/.test(word)) return word;
  // Only when the letters sit among digits, not at the start of a word like "Sl".
  return word.replace(/(?<=[\d,.])[Oo]|[Oo](?=[\d,.])/g, "0").replace(/(?<=[\d,.])[Il]|[Il](?=[\d,.])/g, "1").replace(/(?<=[\d,.])S(?=[\d,.])/g, "5");
}

/** "IMG" -> "1MG", "0.IMG" -> "0.1MG", "SML" -> "5ML": a digit read as a letter before a drug unit. */
export function repairUnitWord(word: string): string {
  return word
    .replace(/^[Il](MG|ML|MCG|G|L|GM)$/i, "1$1")
    .replace(/^S(MG|ML|MCG|GM)$/, "5$1")
    .replace(/(\d\.)[Il](MG|ML|MCG|G|L|GM)\b/i, "$11$2");
}

/** Revenue codes for pharmacy and drugs (0250–0259, 0630–0639): codes there are HCPCS drug codes, never CPT. */
export function isDrugRevenue(revenueCode: string | undefined): boolean {
  return Boolean(revenueCode && /^0(25\d|63\d)$/.test(revenueCode));
}

const DRUG_WORDS = /\b(INJ|INJECTION|MG|MCG|ML|VIAL|TAB|CAP|DOSE|UNITS?|CONTRAST|SOLUTION|SODIUM CHLORIDE)\b/i;

/**
 * Drug codes misread as digits: "J2270" read as "12270" (J as 1) and "Q9967" as
 * "09967" (Q as 0). Only on pharmacy lines or lines that describe a drug, and
 * only where the digits can't be a CPT code in that position.
 */
export function repairDrugCode(code: string, revenueCode: string | undefined, description: string): string | null {
  if (!/^[01]\d{4}$/.test(code)) return null;
  const drugLine = isDrugRevenue(revenueCode) || DRUG_WORDS.test(description);
  if (!drugLine) return null;
  if (code.startsWith("1")) return `J${code.slice(1)}`;
  // CPT codes starting with 0 are anesthesia codes, 00100–01999.
  if (code.startsWith("0") && Number(code) > 1999) return `Q${code.slice(1)}`;
  return null;
}

/** A code with a speck in front ("RA0429" -> "A0429"), or OCR's O for 0 inside it ("8OO53" -> "80053"). */
export function codeCandidates(text: string): string[] {
  const t = text.trim();
  const out = new Set<string>();
  const fixed = t.length >= 5 ? t.slice(0, 1) + t.slice(1).replace(/[Oo]/g, "0").replace(/[Il]/g, "1") : t;
  if (fixed !== t) out.add(fixed);
  if (/^[^\s]{6}$/.test(t)) {
    out.add(t.slice(1));
    // An extra O doubled next to a zero ("J0O131" -> "J0131").
    const doubled = t.replace(/(?<=0)[Oo]|[Oo](?=0)/, "");
    if (doubled.length === 5) out.add(doubled);
  }
  return [...out];
}

/** "21735" in an amount column: OCR dropped the decimal point. Bills print cents, so put it back. */
export function repairMoney(text: string): string | null {
  const m = /^(\(?-?\$?)([\d,]{3,})(\)?(?:\s*CR)?)$/i.exec(text.trim());
  if (!m || m[2]!.replace(/,/g, "").length < 3) return null;
  const digits = m[2]!.replace(/,/g, "");
  return `${m[1]}${digits.slice(0, -2)}.${digits.slice(-2)}${m[3]}`;
}

/** A quantity of one or two characters with letters OCR confuses for digits ("S" for 5, "]" for 1). */
export function repairQuantity(text: string): number | null {
  const t = text.trim();
  if (t.length === 0 || t.length > 3) return null;
  // With a digit already there, the other marks are specks or table rules ("1]"), not digits.
  const mapped = /\d/.test(t) ? t.replace(/[|\][!.,'`]/g, "") : t.replace(/S/g, "5").replace(/[Il|\][!]/g, "1").replace(/[Oo]/g, "0").replace(/B/g, "8").replace(/Z/g, "2");
  const digits = mapped.replace(/\D/g, "");
  if (!digits || digits.length !== mapped.replace(/[^\dA-Za-z]/g, "").length) return null;
  const n = Number(digits);
  return n > 0 && n < 1000 ? n : null;
}

/**
 * Readings of a date whose separators OCR lost or misread: "2026-1127" ->
 * "2026-11-27", "3162026" -> "3/16/2026", "10725726" -> "10/25/26" (each slash
 * read as a 7). The caller keeps the first that is a real, plausible date.
 */
export function repairDate(text: string): string[] {
  const t = text.trim();
  const out: string[] = [];
  const iso = /^((?:19|20)\d{2})[-.]?(0[1-9]|1[0-2])[-.]?(0[1-9]|[12]\d|3[01])$/.exec(t);
  if (iso) return [`${iso[1]}-${iso[2]}-${iso[3]}`];
  const us = /^(\d{1,2})[/.-]?(\d{2})[/.-]?(\d{2}|\d{4})$/.exec(t);
  if (us) out.push(`${us[1]}/${us[2]}/${us[3]}`);
  // Slashes read as 7, 1, l or I.
  const misread = /^(\d{1,2})[71lI|](\d{1,2})[71lI|](\d{4}|\d{2})$/.exec(t);
  if (misread) out.push(`${misread[1]}/${misread[2]}/${misread[3]}`);
  return out;
}
