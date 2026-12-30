"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { formatLongDate } from "@/lib/dates";
import { buildIcs } from "@/lib/letters/ics";
import { formatUSD } from "@/lib/money";
import { newId } from "@/lib/model/constants";
import type { CaseSummary } from "@/lib/storage/case-file";
import { type CaseKey, passcodeProblem } from "@/lib/storage/crypto";
import type { SavedCase, TimelineKind } from "@/lib/storage/schema";

type Opened = { case: SavedCase; key?: CaseKey };

const KIND_LABELS: Record<TimelineKind, string> = {
  created: "Started",
  letter: "Letter",
  report: "Report",
  call: "Phone call",
  mail: "Sent or got mail",
  payment: "Payment",
  reply: "Got an answer",
  other: "Other",
};
const ADDABLE: TimelineKind[] = ["call", "mail", "reply", "payment", "other"];

const storage = () => import("@/lib/storage/cases");

/** The saved cases, or null if this browser won't let the site store anything. */
async function loadCases(): Promise<CaseSummary[] | null> {
  try {
    const { listCases } = await storage();
    return await listCases();
  } catch {
    return null;
  }
}

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function savedOn(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}

function download(text: string, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function PasscodeFields({ id, value, confirm, onValue, onConfirm }: { id: string; value: string; confirm: string; onValue: (v: string) => void; onConfirm: (v: string) => void }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div>
        <label htmlFor={`${id}-p1`} className="block font-semibold">
          New passcode
        </label>
        <input id={`${id}-p1`} type="password" autoComplete="new-password" className="mt-1 w-full rounded-md border border-rule-strong bg-card px-3 py-2" value={value} onChange={(e) => onValue(e.target.value)} />
      </div>
      <div>
        <label htmlFor={`${id}-p2`} className="block font-semibold">
          Type it again
        </label>
        <input id={`${id}-p2`} type="password" autoComplete="new-password" className="mt-1 w-full rounded-md border border-rule-strong bg-card px-3 py-2" value={confirm} onChange={(e) => onConfirm(e.target.value)} />
      </div>
    </div>
  );
}

function CaseDetails({ opened, onChange, onDeleted }: { opened: Opened; onChange: (o: Opened) => void; onDeleted: () => void }) {
  const id = useId();
  const c = opened.case;
  const [status, setStatus] = useState("");
  const [name, setName] = useState(c.name);
  const [notes, setNotes] = useState(c.notes);
  const [entry, setEntry] = useState({ date: today(), kind: "call" as TimelineKind, text: "" });
  const [lockMode, setLockMode] = useState<"none" | "set">("none");
  const [p1, setP1] = useState("");
  const [p2, setP2] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const persist = useCallback(
    async (next: SavedCase, key = opened.key, removeLock = false) => {
      const { saveCase } = await storage();
      const written = await saveCase(next, key, { removeLock });
      onChange({ case: written, key });
      setStatus("Saved.");
      return written;
    },
    [onChange, opened.key],
  );

  // Notes save themselves a moment after typing stops.
  useEffect(() => {
    if (notes === c.notes) return;
    const timer = window.setTimeout(() => void persist({ ...c, notes }), 700);
    return () => window.clearTimeout(timer);
  }, [notes, c, persist]);

  const reminders = [...c.reminders].sort((a, b) => a.date.localeCompare(b.date));
  const timeline = [...c.timeline].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="mt-5 space-y-8 border-t border-rule pt-5">
      <section aria-labelledby={`${id}-rename`}>
        <h3 id={`${id}-rename`} className="text-lg font-bold">
          Name
        </h3>
        <div className="mt-2 flex flex-wrap gap-2">
          <label htmlFor={`${id}-name`} className="sr-only">
            Case name
          </label>
          <input id={`${id}-name`} className="min-w-0 flex-1 rounded-md border border-rule-strong bg-card px-3 py-2" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
          <button type="button" className="btn btn-secondary" disabled={!name.trim() || name === c.name} onClick={() => void persist({ ...c, name: name.trim() })}>
            Rename
          </button>
        </div>
      </section>

      <section aria-labelledby={`${id}-reminders`}>
        <h3 id={`${id}-reminders`} className="text-lg font-bold">
          Deadlines and reminders
        </h3>
        {reminders.length === 0 ? (
          <p className="mt-2 text-ink-soft">No deadlines yet. They appear here when you open the plan (&ldquo;Take action&rdquo;) for this case.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {reminders.map((r) => (
              <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 rounded-md border border-rule p-3">
                <label className="flex min-h-11 flex-1 items-start gap-3">
                  <input
                    type="checkbox"
                    className="mt-1 size-5 shrink-0 accent-primary"
                    checked={r.done}
                    onChange={(e) => void persist({ ...c, reminders: c.reminders.map((x) => (x.id === r.id ? { ...x, done: e.target.checked } : x)) })}
                  />
                  <span className={r.done ? "text-ink-soft line-through" : ""}>
                    <span className="font-semibold">{formatLongDate(r.date)}</span>: {r.title}
                    {r.basis ? <span className="block text-sm text-ink-soft no-underline">{r.basis}</span> : null}
                  </span>
                </label>
                <button
                  type="button"
                  className="min-h-11 rounded-md px-2 text-sm font-semibold text-primary underline"
                  onClick={() => download(buildIcs([{ date: r.date, title: r.title, description: `${r.basis} Made with TrueTotal.` }]), `${r.id.replace(/[^a-z0-9]+/gi, "-")}.ics`, "text/calendar")}
                >
                  Add to calendar<span className="sr-only">: {r.title}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby={`${id}-timeline`}>
        <h3 id={`${id}-timeline`} className="text-lg font-bold">
          What you&apos;ve done
        </h3>
        <form
          className="mt-3 grid gap-3 rounded-md bg-paper p-4 sm:grid-cols-[auto_auto_1fr_auto] sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            if (!entry.text.trim()) return;
            void persist({ ...c, timeline: [...c.timeline, { id: newId("event"), date: entry.date, kind: entry.kind, text: entry.text.trim() }] });
            setEntry({ ...entry, text: "" });
          }}
        >
          <div>
            <label htmlFor={`${id}-date`} className="block text-sm font-semibold">
              Date
            </label>
            <input id={`${id}-date`} type="date" className="mt-1 rounded-md border border-rule-strong bg-card px-3 py-2" value={entry.date} max={today()} onChange={(e) => setEntry({ ...entry, date: e.target.value || today() })} />
          </div>
          <div>
            <label htmlFor={`${id}-kind`} className="block text-sm font-semibold">
              What happened
            </label>
            <select id={`${id}-kind`} className="mt-1 rounded-md border border-rule-strong bg-card px-3 py-2" value={entry.kind} onChange={(e) => setEntry({ ...entry, kind: e.target.value as TimelineKind })}>
              {ADDABLE.map((k) => (
                <option key={k} value={k}>
                  {KIND_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`${id}-text`} className="block text-sm font-semibold">
              Details
            </label>
            <input id={`${id}-text`} className="mt-1 w-full rounded-md border border-rule-strong bg-card px-3 py-2" placeholder="Who you spoke with, what they said" value={entry.text} maxLength={1000} onChange={(e) => setEntry({ ...entry, text: e.target.value })} />
          </div>
          <button type="submit" className="btn btn-secondary" disabled={!entry.text.trim()}>
            Add
          </button>
        </form>
        <ol className="mt-3 space-y-2">
          {timeline.map((t) => (
            <li key={t.id} className="flex gap-3 border-l-4 border-primary-soft py-1 pl-3">
              <span className="w-28 shrink-0 text-sm text-ink-soft">{formatLongDate(t.date)}</span>
              <span>
                <span className="font-semibold">{KIND_LABELS[t.kind]}:</span> {t.text}
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby={`${id}-notes`}>
        <h3 id={`${id}-notes`} className="text-lg font-bold">
          <label htmlFor={`${id}-notes-text`}>Notes</label>
        </h3>
        <textarea
          id={`${id}-notes-text`}
          rows={4}
          className="mt-2 w-full rounded-md border border-rule-strong bg-card p-3"
          value={notes}
          maxLength={20_000}
          onChange={(e) => {
            setNotes(e.target.value);
            setStatus("Saving…");
          }}
          // Save straight away when leaving the box, so nothing typed is lost.
          onBlur={() => {
            if (notes !== c.notes) void persist({ ...c, notes });
          }}
        />
      </section>

      <section aria-labelledby={`${id}-lock`}>
        <h3 id={`${id}-lock`} className="text-lg font-bold">
          Passcode
        </h3>
        <p className="mt-1 text-ink-soft">
          {opened.key ? "This case is locked: it's encrypted on this device." : "This case isn't locked. Anyone using this browser can open it."} If you forget a passcode, no one can open the case, including you.
        </p>
        {lockMode === "set" ? (
          <form
            className="mt-3 space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              const issue = passcodeProblem(p1, p2);
              setProblem(issue);
              if (issue) return;
              setStatus("Locking…");
              const { deriveKey } = await import("@/lib/storage/crypto");
              const key = await deriveKey(p1);
              await persist(c, key);
              setP1("");
              setP2("");
              setLockMode("none");
              setStatus(opened.key ? "Changed the passcode." : "Locked.");
            }}
          >
            <PasscodeFields id={id} value={p1} confirm={p2} onValue={setP1} onConfirm={setP2} />
            {problem ? (
              <p role="alert" className="rounded-md border border-danger/40 bg-danger-soft p-3 text-sm">
                {problem}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <button type="submit" className="btn btn-primary">
                {opened.key ? "Change the passcode" : "Lock this case"}
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => setLockMode("none")}>
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn btn-secondary" onClick={() => setLockMode("set")}>
              {opened.key ? "Change the passcode" : "Add a passcode"}
            </button>
            {opened.key ? (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={async () => {
                  await persist(c, undefined, true);
                  setStatus("Removed the passcode.");
                }}
              >
                Remove the passcode
              </button>
            ) : null}
          </div>
        )}
      </section>

      <section aria-labelledby={`${id}-delete`} className="rounded-md border border-danger/30 p-4">
        <h3 id={`${id}-delete`} className="text-lg font-bold">
          Delete this case
        </h3>
        {confirmDelete ? (
          <div className="mt-2">
            <p>This removes the case from this device. It can&apos;t be undone (unless you exported it).</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                className="btn btn-danger"
                onClick={async () => {
                  const { deleteCase } = await storage();
                  await deleteCase(c.id);
                  onDeleted();
                }}
              >
                Delete it
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => setConfirmDelete(false)}>
                Keep it
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="btn btn-secondary mt-2" onClick={() => setConfirmDelete(true)}>
            Delete this case
          </button>
        )}
      </section>
      <p role="status" aria-live="polite" className="min-h-5 text-sm text-ink-soft">
        {status}
      </p>
    </div>
  );
}

function UnlockForm({ onUnlock }: { onUnlock: (passcode: string) => Promise<string | null> }) {
  const id = useId();
  const [passcode, setPasscode] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <form
      className="mt-4 flex flex-wrap items-end gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setProblem(await onUnlock(passcode));
        setBusy(false);
      }}
    >
      <div className="min-w-0 flex-1">
        <label htmlFor={`${id}-p`} className="block font-semibold">
          Passcode
        </label>
        <input ref={ref} id={`${id}-p`} type="password" autoComplete="current-password" className="mt-1 w-full rounded-md border border-rule-strong bg-card px-3 py-2" value={passcode} onChange={(e) => setPasscode(e.target.value)} />
      </div>
      <button type="submit" className="btn btn-primary" disabled={busy || !passcode}>
        {busy ? "Unlocking…" : "Unlock"}
      </button>
      {problem ? (
        <p role="alert" className="w-full rounded-md border border-danger/40 bg-danger-soft p-3 text-sm">
          {problem}
        </p>
      ) : null}
    </form>
  );
}

export function SavedCases() {
  const [cases, setCases] = useState<CaseSummary[] | null>(null);
  const [opened, setOpened] = useState<Record<string, Opened>>({});
  const [expanded, setExpanded] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [confirmAll, setConfirmAll] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const apply = useCallback((result: CaseSummary[] | null) => {
    setCases(result ?? []);
    if (!result) setMessage({ text: "This browser isn't letting the site store anything, so cases can't be saved here. Private browsing often blocks it.", error: true });
  }, []);

  const refresh = useCallback(async () => apply(await loadCases()), [apply]);

  useEffect(() => {
    let live = true;
    void loadCases().then((result) => live && apply(result));
    return () => {
      live = false;
    };
  }, [apply]);

  const unlock = async (id: string, passcode: string) => {
    const { openCase } = await storage();
    const { WrongPasscode } = await import("@/lib/storage/crypto");
    try {
      const o = await openCase(id, passcode);
      setOpened((m) => ({ ...m, [id]: o }));
      setUnlocking(null);
      setExpanded(id);
      return null;
    } catch (e) {
      return e instanceof WrongPasscode ? "That passcode doesn't open this case. Check it and try again." : "This case is damaged and can't be opened.";
    }
  };

  const ensureOpen = async (id: string) => {
    if (opened[id]) return opened[id];
    const { openCase } = await storage();
    const o = await openCase(id);
    setOpened((m) => ({ ...m, [id]: o }));
    return o;
  };

  const exportCase = async (id: string) => {
    const o = await ensureOpen(id);
    const [{ exportCaseText }, { caseFileName }] = await Promise.all([storage(), import("@/lib/storage/case-file")]);
    download(await exportCaseText(o.case, o.key), caseFileName(o.case, Boolean(o.key)), "application/json");
    setMessage({ text: o.key ? "Downloaded the case file. It's locked with the same passcode." : "Downloaded the case file. It isn't locked: anyone with the file can read it." });
  };

  const importFile = async (file: File) => {
    try {
      const { importCase } = await storage();
      const { locked } = await importCase(await file.text());
      await refresh();
      setMessage({ text: locked ? "Added the case. It's locked: open it with its passcode." : "Added the case." });
    } catch {
      setMessage({ text: "That file isn't a TrueTotal case file, or it's damaged.", error: true });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <a href="/check" className="btn btn-primary">
          Check a new bill
        </a>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void importFile(file);
          }}
        />
        <button type="button" className="btn btn-secondary" onClick={() => fileRef.current?.click()}>
          Import a case file
        </button>
      </div>
      <div role="status" aria-live="polite">
        {message ? <p className={`rounded-md p-4 ${message.error ? "border border-danger/40 bg-danger-soft" : "bg-primary-faint"}`}>{message.text}</p> : null}
      </div>

      {cases === null ? (
        <p className="text-ink-soft">Loading your saved cases…</p>
      ) : cases.length === 0 ? (
        <div className="card p-6">
          <h2 className="text-xl font-bold">No saved cases on this device</h2>
          <p className="mt-2 text-ink-soft">After you check a bill, choose &ldquo;Save it on this device&rdquo; to keep it here. You can also import a case file you exported before.</p>
        </div>
      ) : (
        <ul className="space-y-4" aria-label="Saved cases">
          {cases.map((s) => {
            const o = opened[s.id];
            const name = o?.case.name ?? s.name ?? "Locked case";
            return (
              <li key={s.id} className="card p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-xl font-bold [overflow-wrap:anywhere]">{name}</h2>
                    <p className="mt-1 text-sm text-ink-soft">
                      {s.locked && !o ? "Locked with a passcode · " : ""}
                      Saved {savedOn(s.updatedAt)}
                      {s.documentCount !== undefined ? ` · ${s.documentCount} ${s.documentCount === 1 ? "document" : "documents"}` : ""}
                      {s.amountDueCents !== undefined ? ` · ${formatUSD(s.amountDueCents)} due` : ""}
                    </p>
                    {s.nextReminder ? (
                      <p className="mt-1 text-sm">
                        Next: <strong>{formatLongDate(s.nextReminder.date)}</strong>, {s.nextReminder.title}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {s.locked && !o ? (
                      <button type="button" className="btn btn-primary" onClick={() => setUnlocking(unlocking === s.id ? null : s.id)}>
                        Unlock<span className="sr-only"> this case</span>
                      </button>
                    ) : (
                      <>
                        <a className="btn btn-primary" href={`/check?case=${encodeURIComponent(s.id)}`}>
                          Open<span className="sr-only"> {name}</span>
                        </a>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          aria-expanded={expanded === s.id}
                          onClick={async () => {
                            if (expanded === s.id) setExpanded(null);
                            else {
                              await ensureOpen(s.id);
                              setExpanded(s.id);
                            }
                          }}
                        >
                          Details<span className="sr-only"> for {name}</span>
                        </button>
                        <button type="button" className="btn btn-secondary" onClick={() => void exportCase(s.id)}>
                          Export<span className="sr-only"> {name}</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
                {unlocking === s.id ? <UnlockForm onUnlock={(p) => unlock(s.id, p)} /> : null}
                {expanded === s.id && o ? (
                  <CaseDetails
                    opened={o}
                    onChange={(next) => {
                      setOpened((m) => ({ ...m, [s.id]: next }));
                      void refresh();
                    }}
                    onDeleted={() => {
                      setOpened((m) => {
                        const rest = { ...m };
                        delete rest[s.id];
                        return rest;
                      });
                      setExpanded(null);
                      setMessage({ text: "Deleted the case." });
                      void refresh();
                    }}
                  />
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      <section aria-labelledby="delete-all-heading" className="rounded-lg border border-danger/30 p-5">
        <h2 id="delete-all-heading" className="text-lg font-bold">
          Delete everything
        </h2>
        <p className="mt-1 text-ink-soft">Removes every saved case and anything else this site keeps in this browser.</p>
        {confirmAll ? (
          <div className="mt-3">
            <p className="font-semibold">This can&apos;t be undone. Export any case you want to keep first.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                className="btn btn-danger"
                onClick={async () => {
                  const { deleteEverything } = await storage();
                  await deleteEverything();
                  setOpened({});
                  setExpanded(null);
                  setConfirmAll(false);
                  setMessage({ text: "Deleted everything this site kept in this browser." });
                  await refresh();
                }}
              >
                Delete everything
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => setConfirmAll(false)}>
                Keep my cases
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="btn btn-secondary mt-3" onClick={() => setConfirmAll(true)}>
            Delete everything
          </button>
        )}
      </section>
    </div>
  );
}
