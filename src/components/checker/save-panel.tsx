"use client";

import { useEffect, useId, useRef, useState } from "react";
import { passcodeProblem } from "@/lib/storage/crypto";
import type { OpenedCase, SaveStatus } from "./use-saved-case";

const STATUS_TEXT: Record<SaveStatus, string> = {
  idle: "",
  saving: "Saving…",
  saved: "Saved on this device.",
  error: "We couldn't save. Your browser may be blocking storage for this site.",
};

/** Save the check as a case on this device, with an optional passcode. */
export function SavePanel({
  saved,
  status,
  defaultName,
  onSave,
}: {
  saved: OpenedCase | null;
  status: SaveStatus;
  defaultName: string;
  onSave: (name: string, passcode?: string) => Promise<boolean>;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [lock, setLock] = useState(false);
  const [passcode, setPasscode] = useState("");
  const [confirm, setConfirm] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) nameRef.current?.focus();
  }, [open]);

  if (saved) {
    return (
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md bg-primary-faint px-4 py-3 text-sm">
        <span>
          Saved on this device as <strong>{saved.case.name}</strong>
          {saved.key ? " (locked with a passcode)" : ""}.
        </span>
        <a href="/cases" className="font-semibold text-primary underline">
          Saved cases
        </a>
        <span role="status" aria-live="polite" className="text-ink-soft">
          {status === "saving" ? "Saving…" : status === "error" ? STATUS_TEXT.error : ""}
        </span>
      </div>
    );
  }

  if (!open) {
    return (
      <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
        <span className="text-ink-soft">This check isn&apos;t saved yet.</span>
        <button
          type="button"
          className="min-h-11 rounded-md px-2 font-semibold text-primary underline"
          onClick={() => {
            setName(defaultName);
            setOpen(true);
          }}
        >
          Save it on this device
        </button>
      </div>
    );
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const issue = lock ? passcodeProblem(passcode, confirm) : null;
    setProblem(issue);
    if (issue) return;
    setBusy(true);
    const ok = await onSave(name, lock ? passcode : undefined);
    setBusy(false);
    if (ok) {
      setPasscode("");
      setConfirm("");
      setOpen(false);
    }
  };

  return (
    <form onSubmit={submit} aria-labelledby={`${id}-title`} className="card mt-4 max-w-2xl p-5">
      <h2 id={`${id}-title`} className="text-lg font-bold">
        Save this check on this device
      </h2>
      <p className="mt-1 text-sm text-ink-soft">
        It stays in this browser, not on our servers. Come back to it from <strong>Saved cases</strong>, track what you&apos;ve done, and delete it any time.
      </p>
      <label htmlFor={`${id}-name`} className="mt-4 block font-semibold">
        Name
      </label>
      <input
        ref={nameRef}
        id={`${id}-name`}
        className="mt-1 w-full rounded-md border border-rule-strong bg-card px-3 py-2"
        value={name}
        maxLength={120}
        onChange={(e) => setName(e.target.value)}
      />
      <label className="mt-4 flex min-h-11 items-center gap-3">
        <input type="checkbox" className="size-5 accent-primary" checked={lock} onChange={(e) => setLock(e.target.checked)} />
        <span className="font-semibold">Lock it with a passcode</span>
      </label>
      {lock ? (
        <div className="mt-2 space-y-3 rounded-md border border-rule p-4">
          <p className="text-sm">
            The case is encrypted on this device. <strong>If you forget the passcode, no one can open the case, including you.</strong> We never have a copy, so we can&apos;t reset it.
          </p>
          <div>
            <label htmlFor={`${id}-pass`} className="block font-semibold">
              Passcode
            </label>
            <input
              id={`${id}-pass`}
              type="password"
              autoComplete="new-password"
              aria-describedby={`${id}-pass-hint`}
              className="mt-1 w-full rounded-md border border-rule-strong bg-card px-3 py-2"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
            />
            <p id={`${id}-pass-hint`} className="mt-1 text-sm text-ink-soft">
              At least 6 characters. A short phrase is easiest to remember.
            </p>
          </div>
          <div>
            <label htmlFor={`${id}-confirm`} className="block font-semibold">
              Type it again
            </label>
            <input
              id={`${id}-confirm`}
              type="password"
              autoComplete="new-password"
              className="mt-1 w-full rounded-md border border-rule-strong bg-card px-3 py-2"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </div>
        </div>
      ) : null}
      {problem ? (
        <p role="alert" className="mt-3 rounded-md border border-danger/40 bg-danger-soft p-3 text-sm">
          {problem}
        </p>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? (lock ? "Locking and saving…" : "Saving…") : "Save"}
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
      <p role="status" aria-live="polite" className="mt-2 min-h-5 text-sm">
        {status === "error" ? STATUS_TEXT.error : ""}
      </p>
    </form>
  );
}

/** Asks for the passcode of a locked case opened from a link. */
export function UnlockCard({ onUnlock }: { onUnlock: (passcode: string) => Promise<string | null> }) {
  const id = useId();
  const [passcode, setPasscode] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => inputRef.current?.focus(), []);
  return (
    <form
      className="card mt-8 max-w-xl p-6"
      aria-labelledby={`${id}-title`}
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setProblem(await onUnlock(passcode));
        setBusy(false);
      }}
    >
      <h2 id={`${id}-title`} className="text-xl font-bold">
        This case is locked
      </h2>
      <p className="mt-1 text-ink-soft">Type its passcode to open it. Unlocking takes a moment on purpose, to slow down guessing.</p>
      <label htmlFor={`${id}-pass`} className="mt-4 block font-semibold">
        Passcode
      </label>
      <input
        ref={inputRef}
        id={`${id}-pass`}
        type="password"
        autoComplete="current-password"
        className="mt-1 w-full rounded-md border border-rule-strong bg-card px-3 py-2"
        value={passcode}
        onChange={(e) => setPasscode(e.target.value)}
      />
      {problem ? (
        <p role="alert" className="mt-3 rounded-md border border-danger/40 bg-danger-soft p-3 text-sm">
          {problem}
        </p>
      ) : null}
      <button type="submit" className="btn btn-primary mt-4" disabled={busy || passcode.length === 0}>
        {busy ? "Unlocking…" : "Unlock"}
      </button>
    </form>
  );
}
