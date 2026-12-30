"use client";

import { type Dispatch, useCallback, useEffect, useRef, useState } from "react";
import type { CheckerAction, CheckerState } from "@/lib/checker/state";
import { newId } from "@/lib/model/constants";
import type { CaseKey } from "@/lib/storage/crypto";
import type { Reminder, SavedCase, TimelineKind } from "@/lib/storage/schema";

export type SaveStatus = "idle" | "saving" | "saved" | "error";
export type OpenedCase = { case: SavedCase; key?: CaseKey };

/** Storage code loads only when a case is saved or opened. */
const storage = () => Promise.all([import("@/lib/storage/cases"), import("@/lib/storage/case-file")]);

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Saving the current check as a case on this device, opening a saved case
 * from a ?case= link, and saving again automatically after every change.
 */
export function useSavedCase(state: CheckerState, dispatch: Dispatch<CheckerAction>) {
  const [saved, setSaved] = useState<OpenedCase | null>(null);
  const [status, setStatus] = useState<SaveStatus>("idle");
  /** A locked case waiting for its passcode. */
  const [locked, setLocked] = useState<string | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);
  // The latest saved case, for callbacks that run after the render that created them.
  const savedRef = useRef<OpenedCase | null>(null);
  useEffect(() => {
    savedRef.current = saved;
  }, [saved]);

  const write = useCallback(async (next: SavedCase, key?: CaseKey) => {
    setStatus("saving");
    try {
      const { saveCase } = await import("@/lib/storage/cases");
      const written = await saveCase(next, key);
      setSaved((s) => (s && s.case.id === written.id ? { ...s, case: written } : s));
      setStatus("saved");
      return written;
    } catch {
      setStatus("error");
      return null;
    }
  }, []);

  const load = useCallback(
    (opened: OpenedCase) => {
      setSaved(opened);
      setStatus("saved");
      dispatch({ type: "load", documents: opened.case.documents, answers: opened.case.answers, step: opened.case.documents.length > 0 ? "results" : "add" });
    },
    [dispatch],
  );

  // Open a saved case from /check?case=…, after the first paint.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("case");
    if (!id) return;
    let live = true;
    void (async () => {
      try {
        const [{ isLocked, openCase }] = await storage();
        const isLockedCase = await isLocked(id);
        if (!live) return;
        if (isLockedCase === null) setOpenError("We couldn't find that saved case on this device. It may have been deleted.");
        else if (isLockedCase) setLocked(id);
        else load(await openCase(id));
      } catch {
        if (live) setOpenError("We couldn't open that saved case.");
      }
    })();
    return () => {
      live = false;
    };
  }, [load]);

  /** Tries a passcode for the locked case. Returns an error message, or null when it opened. */
  const unlock = useCallback(
    async (passcode: string): Promise<string | null> => {
      if (!locked) return null;
      const [{ openCase }, { WrongPasscode }] = await storage();
      try {
        load(await openCase(locked, passcode));
        setLocked(null);
        return null;
      } catch (e) {
        return e instanceof WrongPasscode ? "That passcode doesn't open this case. Check it and try again." : "We couldn't open that saved case.";
      }
    },
    [locked, load],
  );

  // Save again shortly after any change to the documents or answers.
  useEffect(() => {
    if (!saved) return;
    if (saved.case.documents === state.documents && saved.case.answers === state.answers) return;
    const timer = window.setTimeout(() => {
      void write({ ...saved.case, documents: state.documents, answers: state.answers }, saved.key);
    }, 700);
    return () => window.clearTimeout(timer);
  }, [saved, state.documents, state.answers, write]);

  /** Saves the current check as a new case, optionally locked with a passcode. */
  const save = useCallback(
    async (name: string, passcode?: string) => {
      setStatus("saving");
      try {
        const [{ lockCase, saveCase }, { newCase }] = await storage();
        const c = newCase(state.documents, state.answers, name);
        const key = passcode ? await lockCase(c, passcode) : undefined;
        const written = passcode ? c : await saveCase(c);
        setSaved({ case: written, key });
        setStatus("saved");
        // So reloading the page reopens this case.
        const url = new URL(window.location.href);
        url.searchParams.set("case", written.id);
        url.searchParams.delete("sample");
        window.history.replaceState(null, "", url);
        return true;
      } catch {
        setStatus("error");
        return false;
      }
    },
    [state.documents, state.answers],
  );

  /** Adds an entry to the case's timeline (only when the case is saved). */
  const addEvent = useCallback(
    (kind: TimelineKind, text: string) => {
      const current = savedRef.current;
      if (!current) return;
      void write({ ...current.case, timeline: [...current.case.timeline, { id: newId("event"), date: today(), kind, text: text.slice(0, 1000) }] }, current.key);
    },
    [write],
  );

  /** Keeps the case's reminders in step with the plan's deadlines, keeping what the person marked done. */
  const syncReminders = useCallback(
    (reminders: Omit<Reminder, "done">[]) => {
      const current = savedRef.current;
      if (!current) return;
      const done = new Map(current.case.reminders.map((r) => [r.id, r.done]));
      const next = reminders.map((r) => ({ ...r, done: done.get(r.id) ?? false }));
      const same = JSON.stringify(next) === JSON.stringify(current.case.reminders);
      if (!same) void write({ ...current.case, reminders: next }, current.key);
    },
    [write],
  );

  /** What the person typed into letters (their name, address…), kept with the case. */
  const saveLetterValues = useCallback(
    (values: Record<string, string | number | boolean>) => {
      const current = savedRef.current;
      if (!current) return;
      if (JSON.stringify(current.case.letters[0]?.values ?? {}) === JSON.stringify(values)) return;
      void write({ ...current.case, letters: [{ templateId: "all", values, updatedAt: new Date().toISOString() }] }, current.key);
    },
    [write],
  );

  return { saved, status, locked, openError, save, unlock, addEvent, syncReminders, saveLetterValues };
}
