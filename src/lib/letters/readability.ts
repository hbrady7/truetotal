/**
 * A plain-language check (Part G, gate 8): the Flesch-Kincaid grade level of
 * a text. Citations, addresses and lines without sentences are left out, so
 * the score reflects the words people have to read.
 */

const ABBREVIATIONS = /\b(e\.g|i\.e|U\.S|No|Dr|Mr|Ms|Mrs|St|Ave|Inc|Co|vs|etc)\./g;

/** Syllables in an English word, by a standard vowel-group estimate. */
export function syllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return 0;
  if (w.length <= 3) return 1;
  const trimmed = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  const groups = trimmed.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

/** Keeps sentence-like prose: drops citations ("45 CFR 149.620"), URLs, phone numbers and short label lines. */
export function proseOf(text: string): string {
  return text
    .split("\n")
    .filter((line) => /[a-z].*[.?!:]$/i.test(line.trim()) && line.trim().split(/\s+/).length >= 4)
    .join(" ")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\b\d+\s+(CFR|U\.S\.C\.)\s+[\d.()a-z-]+/gi, "the rule")
    .replace(/\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}/g, "the number")
    .replace(/\$[\d,]+(\.\d{2})?/g, "an amount")
    .replace(ABBREVIATIONS, "$1");
}

export function fleschKincaidGrade(text: string): number {
  const prose = proseOf(text);
  const sentences = prose.split(/[.?!:]+(?:\s|$)/).filter((s) => /[a-z]/i.test(s));
  const words = prose.split(/\s+/).filter((w) => /[a-z]/i.test(w));
  if (sentences.length === 0 || words.length === 0) return 0;
  const syllableCount = words.reduce((sum, w) => sum + syllables(w), 0);
  return 0.39 * (words.length / sentences.length) + 11.8 * (syllableCount / words.length) - 15.59;
}
