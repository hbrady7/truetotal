/**
 * Saved cases in this browser's IndexedDB. Nothing here ever leaves the
 * device. A locked case is stored only as its sealed (encrypted) form.
 */
import { type DBSchema, deleteDB, type IDBPDatabase, openDB } from "idb";
import { newId } from "@/lib/model/constants";
import { caseFileText, DamagedCase, parseCaseFile, type CaseSummary, summarize, unsealCase } from "./case-file";
import { type CaseKey, deriveKey, seal } from "./crypto";
import { type SavedCase, SavedCaseSchema, type Sealed } from "./schema";

export const DB_NAME = "truetotal";

type StoredCase =
  | { id: string; locked: false; createdAt: string; updatedAt: string; case: SavedCase }
  | { id: string; locked: true; createdAt: string; updatedAt: string; sealed: Sealed };

interface CasesDB extends DBSchema {
  cases: { key: string; value: StoredCase };
}

let connection: Promise<IDBPDatabase<CasesDB>> | null = null;

function db() {
  connection ??= openDB<CasesDB>(DB_NAME, 1, {
    upgrade(database) {
      database.createObjectStore("cases", { keyPath: "id" });
    },
  });
  return connection;
}

export class NeedsPasscode extends Error {
  constructor() {
    super("This case is locked.");
  }
}

export async function listCases(): Promise<CaseSummary[]> {
  const all = await (await db()).getAll("cases");
  return all
    .map((s) => (s.locked ? { id: s.id, locked: true, createdAt: s.createdAt, updatedAt: s.updatedAt } : { ...summarize(s.case), id: s.id }))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** Opens a case. Locked cases need the passcode (or the key from an earlier unlock). */
export async function openCase(id: string, passcodeOrKey?: string | CaseKey): Promise<{ case: SavedCase; key?: CaseKey }> {
  const stored = await (await db()).get("cases", id);
  if (!stored) throw new DamagedCase();
  if (!stored.locked) {
    const parsed = SavedCaseSchema.safeParse(stored.case);
    if (!parsed.success) throw new DamagedCase();
    return { case: { ...parsed.data, id } };
  }
  if (!passcodeOrKey) throw new NeedsPasscode();
  const opened = await unsealCase(stored.sealed, passcodeOrKey);
  return { case: { ...opened.case, id }, key: opened.key };
}

export async function isLocked(id: string): Promise<boolean | null> {
  const stored = await (await db()).get("cases", id);
  return stored ? stored.locked : null;
}

/**
 * Saves a case, sealed with its key when it's locked. A locked case is never
 * written unencrypted by mistake: dropping the lock needs `removeLock`.
 */
export async function saveCase(c: SavedCase, key?: CaseKey, options: { removeLock?: boolean } = {}): Promise<SavedCase> {
  if (!key && !options.removeLock && (await isLocked(c.id))) throw new NeedsPasscode();
  const updated = { ...c, updatedAt: new Date().toISOString() };
  const record: StoredCase = key
    ? { id: c.id, locked: true, createdAt: c.createdAt, updatedAt: updated.updatedAt, sealed: await seal(updated, key) }
    : { id: c.id, locked: false, createdAt: c.createdAt, updatedAt: updated.updatedAt, case: updated };
  await (await db()).put("cases", record);
  return updated;
}

/** Adds a passcode to a case. Returns the key to keep in memory while the case is open. */
export async function lockCase(c: SavedCase, passcode: string): Promise<CaseKey> {
  const key = await deriveKey(passcode);
  await saveCase(c, key);
  return key;
}

export async function deleteCase(id: string): Promise<void> {
  await (await db()).delete("cases", id);
}

/** Deletes every saved case and anything else this site kept in the browser. */
export async function deleteEverything(): Promise<void> {
  if (connection) {
    (await connection).close();
    connection = null;
  }
  await deleteDB(DB_NAME);
  try {
    localStorage.clear();
    sessionStorage.clear();
  } catch {
    // Storage can be blocked (private browsing); there's nothing to clear then.
  }
}

export async function exportCaseText(c: SavedCase, key?: CaseKey): Promise<string> {
  return caseFileText(c, key);
}

/** Imports a case file as a new case. A locked file stays locked: its passcode is asked when it's opened. */
export async function importCase(text: string): Promise<{ id: string; locked: boolean }> {
  const file = parseCaseFile(text);
  const id = newId("case");
  const now = new Date().toISOString();
  const record: StoredCase = file.locked
    ? { id, locked: true, createdAt: now, updatedAt: now, sealed: file.sealed }
    : { id, locked: false, createdAt: file.case.createdAt, updatedAt: now, case: { ...file.case, id } };
  await (await db()).put("cases", record);
  return { id, locked: file.locked };
}
