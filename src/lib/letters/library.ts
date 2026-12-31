/**
 * The letter and phone script templates (C.7). The text lives in
 * content/letters and content/scripts as Markdown; `npm run letters` turns
 * it into library.generated.ts.
 */
import type { Source } from "@/lib/rules/types";
import { LETTER_TEMPLATES, SCRIPT_TEMPLATES } from "./library.generated";

export type Recipient = "provider" | "insurer" | "collector" | "bureau" | "none";

export type TemplateDoc = {
  id: string;
  title: string;
  summary: string;
  recipient: Recipient;
  /** The legal basis in one or two plain sentences (letters only). */
  basis: string | null;
  sources: Source[];
  body: string;
};

export const LETTERS: TemplateDoc[] = LETTER_TEMPLATES;
export const SCRIPTS: TemplateDoc[] = SCRIPT_TEMPLATES;

export function letterById(id: string | null | undefined): TemplateDoc | undefined {
  return LETTERS.find((l) => l.id === id);
}

export function scriptById(id: string | null | undefined): TemplateDoc | undefined {
  return SCRIPTS.find((s) => s.id === id);
}

export const MAILING_TIPS = [
  "Send it by certified mail with a return receipt, so you can prove when it arrived.",
  "Put your account number on every page.",
  "Keep a copy of everything you send and everything you get back.",
  "Use the address for billing questions or disputes, not the address for payments.",
  "Write down the date you sent it. If you don't hear back in about 30 days, call and ask.",
];
