"use client";

import { useId, useRef, useState, type DragEvent } from "react";
import type { CaseDocument } from "@/lib/model";
import { DOCUMENT_KIND_LABELS } from "@/lib/model/constants";
import { plural } from "./format";

export type AddStepProps = {
  documents: CaseDocument[];
  reading: { name: string; message: string } | null;
  error: string | null;
  onFiles: (files: File[]) => void;
  onPaste: (text: string) => void;
  onManual: () => void;
  onSample: () => void;
  onRemove: (docId: string) => void;
  onCancel: () => void;
  onContinue: () => void;
};

export function AddStep(props: AddStepProps) {
  const { documents, reading, error } = props;
  const fileInput = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasted, setPasted] = useState("");
  const pasteId = useId();
  const busy = reading !== null;

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    if (busy) return;
    const files = [...event.dataTransfer.files];
    if (files.length) props.onFiles(files);
  };

  return (
    <div className="mt-8 grid gap-8 lg:grid-cols-[1.4fr_1fr]">
      <div>
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={`card flex flex-col items-center gap-4 border-2 border-dashed px-6 py-10 text-center ${dragging ? "border-primary bg-primary-faint" : "border-rule-strong/50"}`}
        >
          <svg aria-hidden="true" viewBox="0 0 48 48" className="size-12 text-primary">
            <rect x="11" y="5" width="26" height="36" rx="4" fill="currentColor" opacity="0.12" />
            <path d="M24 30V16m0 0l-6 6m6-6l6 6" stroke="currentColor" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div>
            <p className="text-xl font-bold">Add your bill</p>
            <p className="mt-1 text-ink-soft">A PDF works best. You can add more than one document, like the bill and your insurance statement.</p>
          </div>
          <input
            ref={fileInput}
            type="file"
            accept="application/pdf,.pdf,image/*"
            multiple
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => {
              const files = [...(e.target.files ?? [])];
              e.target.value = "";
              if (files.length) props.onFiles(files);
            }}
          />
          <button type="button" className="btn btn-primary text-lg" disabled={busy} onClick={() => fileInput.current?.click()}>
            Choose a file
          </button>
          <p className="text-sm text-ink-soft">Your bill is read on this device. It is not uploaded.</p>
        </div>

        <div aria-live="polite" role="status" className="mt-4 min-h-6">
          {reading ? (
            <div className="card flex items-center justify-between gap-4 p-4">
              <div className="flex items-center gap-3">
                <span aria-hidden="true" className="size-5 animate-spin rounded-full border-[3px] border-primary-soft border-t-primary" />
                <span>
                  <span className="font-semibold">{reading.name}:</span> {reading.message}…
                </span>
              </div>
              <button type="button" className="btn btn-secondary min-h-11 px-4 py-2" onClick={props.onCancel}>
                Cancel
              </button>
            </div>
          ) : null}
        </div>
        {error ? (
          <p role="alert" className="mt-2 rounded-md border border-danger/40 bg-danger-soft p-4 text-ink">
            {error}
          </p>
        ) : null}

        <h2 className="mt-8 text-xl font-bold">Other ways to add a bill</h2>
        <ul className="mt-3 grid gap-3 sm:grid-cols-3">
          <li>
            <button type="button" className="btn btn-secondary w-full" disabled={busy} aria-expanded={pasteOpen} aria-controls={pasteId} onClick={() => setPasteOpen((v) => !v)}>
              Paste text
            </button>
          </li>
          <li>
            <button type="button" className="btn btn-secondary w-full" disabled={busy} onClick={props.onManual}>
              Type it in
            </button>
          </li>
          <li>
            <button type="button" className="btn btn-secondary w-full" disabled={busy} onClick={props.onSample}>
              Try a sample bill
            </button>
          </li>
        </ul>
        <div id={pasteId} hidden={!pasteOpen} className="mt-4">
          <label htmlFor={`${pasteId}-text`} className="font-semibold">
            Paste the text of your bill
          </label>
          <p id={`${pasteId}-hint`} className="text-sm text-ink-soft">
            Copy it from your hospital&apos;s online billing page or an email. Include the lines with dates, codes and amounts.
          </p>
          <textarea
            id={`${pasteId}-text`}
            aria-describedby={`${pasteId}-hint`}
            className="mt-2 h-40 w-full rounded-md border border-rule-strong bg-card p-3 font-mono text-sm"
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
          />
          <button
            type="button"
            className="btn btn-primary mt-3"
            disabled={busy || pasted.trim().length < 10}
            onClick={() => {
              props.onPaste(pasted);
              setPasted("");
              setPasteOpen(false);
            }}
          >
            Read this text
          </button>
        </div>
      </div>

      <aside className="space-y-4">
        {documents.length > 0 ? (
          <section aria-labelledby="added-heading" className="card p-5">
            <h2 id="added-heading" className="text-lg font-bold">
              Added so far
            </h2>
            <ul className="mt-3 divide-y divide-rule">
              {documents.map((doc) => (
                <li key={doc.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{doc.name}</p>
                    <p className="text-sm text-ink-soft">
                      {DOCUMENT_KIND_LABELS[doc.kind]} · {plural(doc.lines.length, "line")}
                    </p>
                  </div>
                  <button type="button" className="min-h-11 shrink-0 rounded-md px-3 font-semibold text-primary underline" onClick={() => props.onRemove(doc.id)}>
                    Remove<span className="sr-only"> {doc.name}</span>
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" className="btn btn-primary mt-4 w-full" disabled={busy} onClick={props.onContinue}>
              Continue
            </button>
          </section>
        ) : null}
        <section aria-labelledby="tips-heading" className="rounded-lg bg-primary-faint p-5">
          <h2 id="tips-heading" className="text-lg font-bold">
            Which bill works best?
          </h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-ink-soft marker:text-primary">
            <li>An itemized bill, which lists every charge with a date, a code and a price.</li>
            <li>Only have a short summary? Add it anyway. We&apos;ll help you ask for the itemized bill.</li>
            <li>Add your insurer&apos;s Explanation of Benefits (EOB) too, if you have one.</li>
          </ul>
        </section>
      </aside>
    </div>
  );
}
