/**
 * Pure helpers for saved cases: making a new case, summaries for the list,
 * and case files for export and import. No browser storage here, so it's
 * tested in Node.
 */
import type { CaseDocument } from "@/lib/model";
import { newId } from "@/lib/model/constants";
import type { Answers } from "@/lib/rules/types";
import { type CaseKey, seal, unseal, WrongPasscode } from "./crypto";
import { defaultCaseName } from "./names";
import { type CaseFile, CaseFileSchema, type SavedCase, SavedCaseSchema, type Sealed } from "./schema";

export { defaultCaseName };

export { WrongPasscode };

export class DamagedCase extends Error {
  constructor() {
    super("This case file is damaged or isn't a TrueTotal case.");
  }
}

export function localDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function newCase(documents: CaseDocument[], answers: Answers, name: string, now = new Date()): SavedCase {
  const at = now.toISOString();
  return {
    format: "truetotal-case",
    version: 1,
    id: newId("case"),
    name: name.trim().slice(0, 120) || defaultCaseName(documents, now),
    createdAt: at,
    updatedAt: at,
    documents,
    answers,
    notes: "",
    // The person's own calendar date, not the UTC one.
    timeline: [{ id: newId("event"), date: localDate(now), kind: "created", text: "Started this case" }],
    reminders: [],
    letters: [],
  };
}

/** What the saved-cases list shows. A locked case shows nothing about the bill, not even its name. */
export type CaseSummary = {
  id: string;
  locked: boolean;
  createdAt: string;
  updatedAt: string;
  name?: string;
  documentCount?: number;
  amountDueCents?: number;
  nextReminder?: { date: string; title: string };
};

export function summarize(c: SavedCase, locked = false): CaseSummary {
  if (locked) return { id: c.id, locked: true, createdAt: c.createdAt, updatedAt: c.updatedAt };
  const due = c.documents.reduce<number | undefined>((sum, d) => {
    const v = d.header.totals.amountDueCents;
    return v === undefined ? sum : (sum ?? 0) + v;
  }, undefined);
  const next = c.reminders.filter((r) => !r.done).sort((a, b) => a.date.localeCompare(b.date))[0];
  return {
    id: c.id,
    locked: false,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
    name: c.name,
    documentCount: c.documents.length,
    amountDueCents: due,
    nextReminder: next ? { date: next.date, title: next.title } : undefined,
  };
}

/** A case file for download: the case itself, or sealed with the case's key when it's locked. */
export async function caseFileText(c: SavedCase, key?: CaseKey): Promise<string> {
  const file: CaseFile = key
    ? { format: "truetotal-case-file", version: 1, locked: true, sealed: await seal(c, key) }
    : { format: "truetotal-case-file", version: 1, locked: false, case: c };
  return JSON.stringify(file);
}

export function parseCaseFile(text: string): CaseFile {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new DamagedCase();
  }
  const parsed = CaseFileSchema.safeParse(json);
  if (!parsed.success) throw new DamagedCase();
  return parsed.data;
}

/** Opens a sealed case. Throws WrongPasscode or DamagedCase. */
export async function unsealCase(sealed: Sealed, passcodeOrKey: string | CaseKey): Promise<{ case: SavedCase; key: CaseKey }> {
  const { value, caseKey } = await unseal(sealed, passcodeOrKey);
  const parsed = SavedCaseSchema.safeParse(value);
  if (!parsed.success) throw new DamagedCase();
  return { case: parsed.data, key: caseKey };
}

/** A safe file name for a case export. */
export function caseFileName(c: Pick<SavedCase, "name">, locked: boolean): string {
  const base = locked ? "locked-case" : c.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "case";
  return `${base}.truetotal.json`;
}
