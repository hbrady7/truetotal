"use client";

import { useEffect, useId, useRef, useState, type DragEvent } from "react";
import { claudeStatus } from "@/lib/claude/status";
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
  /** Photos that look blurry or dark, waiting for the person to retake them or read them anyway. */
  photoCheck: { problems: string[]; target?: string } | null;
  onUseAnyway: () => void;
  onDismissCheck: () => void;
  /** Documents read from photos, which can take another page. */
  pageableDocs: string[];
  onAddPage: (docId: string, files: File[]) => void;
  /** Files waiting for the person to choose how to read them (only when the Claude reader is on). */
  choice: { name: string; count: number; recommended: "device" | "claude" } | null;
  onChoose: (method: "device" | "claude") => void;
  onCancelChoice: () => void;
};

function RecommendedTag({ placeholder = false }: { placeholder?: boolean }) {
  // The placeholder keeps both buttons level on wide screens; it's invisible and hidden from screen readers.
  return (
    <span
      aria-hidden={placeholder || undefined}
      className={`mb-2 self-start rounded-full bg-primary-faint px-3 py-0.5 text-sm font-bold text-primary ${placeholder ? "invisible hidden sm:inline-flex" : "inline-flex"}`}
    >
      Recommended for this file
    </span>
  );
}

function ReadChoiceCard({ choice, onChoose, onCancel }: { choice: NonNullable<AddStepProps["choice"]>; onChoose: AddStepProps["onChoose"]; onCancel: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus(), []);
  const device = choice.recommended === "device";
  return (
    <div ref={ref} tabIndex={-1} role="group" aria-labelledby="read-choice-heading" className="card mt-2 p-5 focus:outline-none sm:p-6">
      <h2 id="read-choice-heading" className="text-lg font-bold">
        How should we read {choice.count === 1 ? "this file" : "these files"}?
      </h2>
      <p className="mt-1 text-ink-soft [overflow-wrap:anywhere]">{choice.name}</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col rounded-lg border border-rule p-4">
          <RecommendedTag placeholder={!device} />
          <button type="button" className={`btn ${device ? "btn-primary" : "btn-secondary"}`} onClick={() => onChoose("device")}>
            Read privately on this device
          </button>
          <p className="mt-3 text-sm text-ink-soft">Free, and nothing leaves your phone or computer. Works best for PDFs you downloaded from a patient portal.</p>
        </div>
        <div className="flex flex-col rounded-lg border border-rule p-4">
          <RecommendedTag placeholder={device} />
          <button type="button" className={`btn ${device ? "btn-secondary" : "btn-primary"}`} onClick={() => onChoose("claude")}>
            Read with Claude (more accurate for photos)
          </button>
          <p className="mt-3 text-sm text-ink-soft">
            The pages are sent to Anthropic&apos;s Claude to be read, and what it reads comes straight back to you. We don&apos;t store the pages or keep a
            record of what they say. Anthropic deletes what it receives within 30 days, unless a safety review or the law requires keeping it, and by
            default doesn&apos;t use it to train its models. You choose for each file.{" "}
            <a href="/privacy#claude" className="font-semibold text-primary underline">
              More about privacy
            </a>
          </p>
        </div>
      </div>
      <button type="button" className="mt-4 min-h-11 rounded-md px-2 font-semibold text-primary underline" onClick={onCancel}>
        Cancel
      </button>
    </div>
  );
}

export function AddStep(props: AddStepProps) {
  const { documents, reading, error } = props;
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  // Which photo document the next camera picture is a page of (null: a new document).
  const cameraTarget = useRef<string | null>(null);
  const checkRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasted, setPasted] = useState("");
  const pasteId = useId();
  const busy = reading !== null || props.photoCheck !== null || props.choice !== null;
  // With the optional Claude reader on, a file may leave the device, so the promise below changes.
  const [readerOn, setReaderOn] = useState(false);
  useEffect(() => {
    let live = true;
    void claudeStatus().then((s) => live && setReaderOn(s === "on"));
    return () => {
      live = false;
    };
  }, []);

  const openCamera = (target: string | null) => {
    cameraTarget.current = target;
    cameraInput.current?.click();
  };

  // Bring the retake question into view and to the screen reader's attention.
  useEffect(() => {
    if (props.photoCheck) checkRef.current?.focus();
  }, [props.photoCheck]);

  // Keep the reading progress on screen: on a phone it sits below the upload box.
  const statusRef = useRef<HTMLDivElement>(null);
  const isReading = reading !== null;
  useEffect(() => {
    if (isReading) statusRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [isReading]);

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
            <p className="mt-1 text-ink-soft">A PDF works best, and photos work too. You can add more than one document, like the bill and your insurance statement.</p>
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
          <input
            ref={cameraInput}
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => {
              const files = [...(e.target.files ?? [])];
              e.target.value = "";
              const target = cameraTarget.current;
              cameraTarget.current = null;
              if (!files.length) return;
              if (target) props.onAddPage(target, files);
              else props.onFiles(files);
            }}
          />
          <div className="grid w-full max-w-xs gap-3 sm:flex sm:max-w-none sm:justify-center">
            <button type="button" className="btn btn-primary text-lg" disabled={busy} onClick={() => fileInput.current?.click()}>
              Choose a file
            </button>
            {/* Phones and tablets only: on a computer, "Choose a file" takes photos too. */}
            <button type="button" className="btn btn-secondary hidden text-lg pointer-coarse:inline-flex" disabled={busy} onClick={() => openCamera(null)}>
              Take a photo
            </button>
          </div>
          <p className="text-sm text-ink-soft">
            {readerOn ? "You'll choose how it's read. Nothing is sent unless you pick Claude." : "Your bill is read on this device. It is not uploaded."}
          </p>
        </div>

        <div ref={statusRef} aria-live="polite" role="status" className="mt-4 min-h-6 scroll-mb-4">
          {reading ? (
            <div className="card flex items-center justify-between gap-4 p-4">
              <div className="flex items-center gap-3">
                <span aria-hidden="true" className="size-5 shrink-0 animate-spin rounded-full border-[3px] border-primary-soft border-t-primary" />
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
        {props.choice ? <ReadChoiceCard choice={props.choice} onChoose={props.onChoose} onCancel={props.onCancelChoice} /> : null}
        {props.photoCheck ? (
          <div ref={checkRef} tabIndex={-1} role="group" aria-labelledby="photo-check-heading" className="card mt-2 border-l-4 border-l-primary p-5 focus:outline-none">
            <h2 id="photo-check-heading" className="text-lg font-bold">
              {props.photoCheck.problems.length === 1 && !props.photoCheck.problems[0]!.startsWith("Photo ") ? props.photoCheck.problems[0] : "Some photos may not read well"}
            </h2>
            {props.photoCheck.problems.length > 1 || props.photoCheck.problems[0]!.startsWith("Photo ") ? (
              <ul className="mt-2 list-disc pl-5">
                {props.photoCheck.problems.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            ) : null}
            <p className="mt-2 text-ink-soft">Blurry or dark photos often read wrong. For the best result, lay the page flat, use bright light, and get all four corners in.</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  const target = props.photoCheck?.target ?? null;
                  props.onDismissCheck();
                  openCamera(target);
                }}
              >
                Retake the photo
              </button>
              <button type="button" className="btn btn-secondary" onClick={props.onUseAnyway}>
                Read it anyway
              </button>
            </div>
          </div>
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
                      {props.pageableDocs.includes(doc.id) && doc.pageCount > 1 ? ` · ${plural(doc.pageCount, "page")}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap justify-end">
                    {props.pageableDocs.includes(doc.id) ? (
                      <button type="button" className="min-h-11 rounded-md px-3 font-semibold text-primary underline disabled:opacity-50" disabled={busy} onClick={() => openCamera(doc.id)}>
                        Add a page<span className="sr-only"> to {doc.name}</span>
                      </button>
                    ) : null}
                    <button type="button" className="min-h-11 rounded-md px-3 font-semibold text-primary underline" onClick={() => props.onRemove(doc.id)}>
                      Remove<span className="sr-only"> {doc.name}</span>
                    </button>
                  </div>
                </li>
              ))}
            </ul>
            <button type="button" className="btn btn-primary mt-4 w-full" disabled={busy} onClick={props.onContinue}>
              Continue
            </button>
          </section>
        ) : null}
        <section aria-labelledby="photo-tips-heading" className="rounded-lg border border-rule p-5">
          <h2 id="photo-tips-heading" className="text-lg font-bold">
            Taking a photo?
          </h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-ink-soft marker:text-primary">
            <li>Lay the page flat, on a darker table if you can.</li>
            <li>Use bright, even light, without your shadow on the page.</li>
            <li>Get all four corners in, and hold the phone straight above.</li>
            <li>One page per photo. Use &ldquo;Add a page&rdquo; for the next one.</li>
          </ul>
        </section>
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
