"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { checkerReducer, initialState, manualDocument, type Step } from "@/lib/checker/state";
import { claudeStatus } from "@/lib/claude/status";
import type { CaseDocument } from "@/lib/model";
import { checkPhotosOnDevice, ReadError, readPdfOnDevice, readPhotosOnDevice, readTextOnDevice } from "@/lib/reader/client";
import type { PhotoQuality } from "@/lib/reader/ocr";
import type { PageText } from "@/lib/reader/types";
import type { NextStep } from "@/lib/rules/types";
import { loadPdf, loadReport } from "@/lib/letters/lazy";
import { defaultCaseName } from "@/lib/storage/names";
import { AddStep } from "./add-step";
import { SavePanel, UnlockCard } from "./save-panel";
import { useSavedCase } from "./use-saved-case";
import { StepHeader } from "./step-header";

/** How long the page settles before it starts getting ready to work offline. */
const OFFLINE_WARMUP_DELAY_MS = 10_000;

function StepLoading() {
  return (
    <p role="status" aria-live="polite" className="mt-8 flex items-center gap-3 text-lg">
      <span aria-hidden="true" className="size-5 shrink-0 animate-spin rounded-full border-[3px] border-primary-soft border-t-primary" />
      Loading the next step…
    </p>
  );
}

// Later steps load only when needed, so the checker opens quickly on phones.
// One import site per step: the bundler makes a separate loader for each place a module is imported,
// so the step itself, the preloading and the offline warm-up all use these same functions.
const loadReview = () => import("./review-step");
const loadQuestions = () => import("./questions-step");
const loadResults = () => import("./results-step");
const loadAct = () => import("./act-step");
const ReviewStep = dynamic(() => loadReview().then((m) => m.ReviewStep), { loading: () => <StepLoading /> });
const ActStep = dynamic(() => loadAct().then((m) => m.ActStep), { loading: () => <StepLoading /> });
const QuestionsStep = dynamic(() => loadQuestions().then((m) => m.QuestionsStep), { loading: () => <StepLoading /> });
const ResultsStep = dynamic(() => loadResults().then((m) => m.ResultsStep), { loading: () => <StepLoading /> });

const isPdf = (file: File) => file.type === "application/pdf" || /\.pdf$/i.test(file.name);
const isPhoto = (file: File) => file.type.startsWith("image/") || /\.(jpe?g|png|webp|heic|heif|gif|bmp|tiff?)$/i.test(file.name);

function photoProblem(q: PhotoQuality): string | null {
  if (q.tooDark && q.blurry) return "looks dark and blurry";
  if (q.tooDark) return "looks dark";
  if (q.blurry) return "looks blurry";
  return null;
}

function photosName(files: File[]): string {
  return files.length === 1 ? files[0]!.name : `${files[0]!.name} and ${files.length - 1} more ${files.length === 2 ? "page" : "pages"}`;
}

type PhotoCheck = { files: File[]; target?: string; problems: string[]; note?: string };

/** Files waiting for the person to choose how to read them (only when the Claude reader is on). */
type ReadChoice = { files: File[] };

const CLAUDE_FELL_BACK = "Claude couldn't read this just now, so we read it on this device instead.";

function withNote(document: CaseDocument, note?: string): CaseDocument {
  return note ? { ...document, notes: [note, ...document.notes] } : document;
}

const INTROS: Partial<Record<Step, string>> = {
  add: "Start with your bill. Everything is read on this device.",
  review: "Here's what we read. Look it over and fix anything we got wrong. Lines marked \"Check this\" are ones we weren't sure about.",
  questions: "A few quick questions help us check your rights. Each one says why we ask. Skip any you like. Your answers stay on this device.",
  results: "Each finding shows what we saw, how sure we are, and what you can do about it.",
  act: "Your next steps, in order, with letters you can download and what to say on the phone.",
};

export function Checker() {
  const [state, dispatch] = useReducer(checkerReducer, initialState);
  const [reading, setReading] = useState<{ name: string; message: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actFocus, setActFocus] = useState<NextStep | undefined>(undefined);
  const [photoCheck, setPhotoCheck] = useState<PhotoCheck | null>(null);
  const cases = useSavedCase(state, dispatch);
  const [choice, setChoice] = useState<ReadChoice | null>(null);
  // Pages already read for each photo document, so another page can be added without reading them again.
  const photoPages = useRef(new Map<string, PageText[]>());
  const [pageableDocs, setPageableDocs] = useState<string[]>([]);
  const cancelRef = useRef<(() => void) | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);
  const sampleStarted = useRef(false);

  // Move focus to the new step's heading so keyboard and screen reader users land in the right place.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus();
    window.scrollTo({ top: 0 });
  }, [state.step]);

  // Once the page has settled, get ready to work offline: the later steps' code, the reader and pdf.js.
  // One module per idle moment, so getting ready never holds up a tap or a key press.
  useEffect(() => {
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (process.env.NODE_ENV !== "production" || saveData || !("serviceWorker" in navigator)) return;
    // The later steps' code comes first, so the list of files to keep includes it.
    const loaders: (() => Promise<unknown>)[] = [
      loadReview,
      loadQuestions,
      loadResults,
      loadAct,
      loadPdf,
      loadReport,
      () => import("@/lib/reader/client").then(({ prepareForOffline }) => prepareForOffline()),
    ];
    let cancelled = false;
    let handle = 0;
    // Safari has no requestIdleCallback.
    const hasIdle = "requestIdleCallback" in window;
    const next = (i: number) => {
      if (cancelled || i >= loaders.length) return;
      const run = () => void loaders[i]!().catch(() => undefined).then(() => next(i + 1));
      handle = hasIdle ? window.requestIdleCallback(run, { timeout: 10_000 }) : window.setTimeout(run, 300);
    };
    const timer = window.setTimeout(() => next(0), OFFLINE_WARMUP_DELAY_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (hasIdle) window.cancelIdleCallback(handle);
      else window.clearTimeout(handle);
    };
  }, []);

  // Ask early whether the site has the Claude reader on, so the answer is ready when a file arrives.
  useEffect(() => {
    void claudeStatus();
  }, []);

  /** Reads photos as one document (one page each), or as more pages of an existing photo document. */
  const readPhotos = useCallback(async (files: File[], target?: string, note?: string) => {
    const existing = target ? state.documents.find((d) => d.id === target) : undefined;
    const name = existing?.name ?? photosName(files);
    setReading({ name, message: "Getting ready" });
    const job = readPhotosOnDevice(files, name, (message) => setReading({ name, message }), target ? photoPages.current.get(target) : undefined);
    cancelRef.current = job.cancel;
    try {
      const { document: read, photoPages: pages } = await job.promise;
      const document = withNote(read, note);
      const docId = existing ? existing.id : document.id;
      if (pages) photoPages.current.set(docId, pages);
      if (existing) dispatch({ type: "replaceDocument", docId, document });
      else dispatch({ type: "addDocument", document });
      setPageableDocs((ids) => (ids.includes(docId) ? ids : [...ids, docId]));
      return true;
    } catch (e) {
      if (e instanceof ReadError && e.code === "cancelled") return false;
      setError(e instanceof ReadError ? e.message : "Something went wrong while reading this photo. Try again, or type the lines in.");
      return false;
    } finally {
      cancelRef.current = null;
      setReading(null);
    }
  }, [state.documents]);

  /** Checks photos for blur and darkness first; a bad one waits for the person to retake it or go ahead. */
  const startPhotos = useCallback(
    async (files: File[], target?: string, note?: string): Promise<"added" | "waiting" | "failed"> => {
      setReading({ name: photosName(files), message: "Checking the photo" });
      const job = checkPhotosOnDevice(files);
      cancelRef.current = job.cancel;
      let quality: PhotoQuality[];
      try {
        quality = await job.promise;
      } catch (e) {
        if (!(e instanceof ReadError && e.code === "cancelled")) setError(e instanceof ReadError ? e.message : "We couldn't open this photo.");
        return "failed";
      } finally {
        cancelRef.current = null;
        setReading(null);
      }
      const problems = quality.flatMap((q, i) => {
        const problem = photoProblem(q);
        if (!problem) return [];
        return [files.length === 1 ? `This photo ${problem}` : `Photo ${i + 1} (${files[i]!.name}) ${problem}`];
      });
      if (problems.length > 0) {
        setPhotoCheck({ files, target, problems, note });
        return "waiting";
      }
      return (await readPhotos(files, target, note)) ? "added" : "failed";
    },
    [readPhotos],
  );

  const readFile = useCallback(async (file: File, note?: string) => {
    setReading({ name: file.name, message: "Getting ready" });
    const job = readPdfOnDevice(file, (message) => setReading({ name: file.name, message }));
    cancelRef.current = job.cancel;
    try {
      const { document } = await job.promise;
      dispatch({ type: "addDocument", document: withNote(document, note) });
      return true;
    } catch (e) {
      if (e instanceof ReadError && e.code === "cancelled") return false;
      setError(e instanceof ReadError ? e.message : "Something went wrong while reading this file. Try again, or type the lines in.");
      return false;
    } finally {
      cancelRef.current = null;
      setReading(null);
    }
  }, []);

  /** Reads PDFs one by one and photos chosen together as one document, all on this device. */
  const readOnDevice = useCallback(
    async (files: File[], note?: string) => {
      let ok = true;
      for (const file of files.filter(isPdf)) if (!(await readFile(file, note))) ok = false;
      // Photos chosen together are pages of one document.
      const photos = files.filter((f) => !isPdf(f) && isPhoto(f));
      if (photos.length > 0) {
        const outcome = await startPhotos(photos, undefined, note);
        if (outcome !== "added") ok = false;
      }
      return ok;
    },
    [readFile, startPhotos],
  );

  const onFiles = useCallback(
    async (files: File[]) => {
      setError(null);
      const other = files.filter((f) => !isPdf(f) && !isPhoto(f));
      if (other.length > 0) setError(`${other[0]!.name} isn't a PDF or a photo. Add a PDF or a photo of your bill, paste its text, or type the lines in.`);
      const readable = files.filter((f) => isPdf(f) || isPhoto(f));
      if (readable.length === 0) return;
      // With the Claude reader on, the person chooses how to read it. Nothing is sent until they do.
      // Ask the (cached) status check itself, so a file added before it answers still gets the choice.
      if ((await claudeStatus()) === "on") {
        setChoice({ files: readable });
        return;
      }
      if ((await readOnDevice(readable)) && other.length === 0) dispatch({ type: "goTo", step: "review" });
    },
    [readOnDevice],
  );

  /** Reads with Claude; if Claude can't, reads on this device and says so. */
  const readWithClaudeOrDevice = useCallback(
    async (files: File[]) => {
      const { readWithClaude, ClaudeUnavailable } = await import("@/lib/claude/client");
      const groups: { files: File[]; source: "pdf" | "photos"; name: string }[] = [
        ...files.filter(isPdf).map((f) => ({ files: [f], source: "pdf" as const, name: f.name })),
        ...(files.some((f) => !isPdf(f)) ? [{ files: files.filter((f) => !isPdf(f)), source: "photos" as const, name: photosName(files.filter((f) => !isPdf(f))) }] : []),
      ];
      let ok = true;
      for (const group of groups) {
        setReading({ name: group.name, message: "Getting the pages ready" });
        const job = readWithClaude(group.files, group.source, group.name, (message) => setReading({ name: group.name, message }));
        cancelRef.current = job.cancel;
        try {
          const { document } = await job.promise;
          dispatch({ type: "addDocument", document });
        } catch (e) {
          if (e instanceof ReadError && e.code === "cancelled") {
            ok = false;
            continue;
          }
          if (!(e instanceof ClaudeUnavailable)) setError("Something went wrong while reading this file. Try again, or type the lines in.");
          cancelRef.current = null;
          setReading(null);
          if (!(await readOnDevice(group.files, CLAUDE_FELL_BACK))) ok = false;
        } finally {
          cancelRef.current = null;
          setReading(null);
        }
      }
      return ok;
    },
    [readOnDevice],
  );

  const onChoose = useCallback(
    async (method: "device" | "claude") => {
      const pending = choice;
      if (!pending) return;
      setChoice(null);
      const ok = method === "claude" ? await readWithClaudeOrDevice(pending.files) : await readOnDevice(pending.files);
      if (ok) dispatch({ type: "goTo", step: "review" });
    },
    [choice, readOnDevice, readWithClaudeOrDevice],
  );

  const onAddPage = useCallback(
    async (docId: string, files: File[]) => {
      setError(null);
      const photos = files.filter(isPhoto);
      if (photos.length === 0) {
        setError("Add a page as a photo.");
        return;
      }
      await startPhotos(photos, docId);
    },
    [startPhotos],
  );

  const onUseAnyway = useCallback(async () => {
    const check = photoCheck;
    if (!check) return;
    setPhotoCheck(null);
    const added = await readPhotos(check.files, check.target, check.note);
    if (added && !check.target) dispatch({ type: "goTo", step: "review" });
  }, [photoCheck, readPhotos]);

  const onPaste = useCallback(async (text: string) => {
    setError(null);
    setReading({ name: "Pasted text", message: "Reading" });
    const job = readTextOnDevice(text, "Pasted text", (message) => setReading({ name: "Pasted text", message }));
    cancelRef.current = job.cancel;
    try {
      const { document } = await job.promise;
      dispatch({ type: "addDocument", document });
      dispatch({ type: "goTo", step: "review" });
    } catch (e) {
      if (!(e instanceof ReadError && e.code === "cancelled")) setError("We couldn't read that text. Try typing the lines in instead.");
    } finally {
      cancelRef.current = null;
      setReading(null);
    }
  }, []);

  const onSample = useCallback(async () => {
    setError(null);
    try {
      const response = await fetch("/samples/sample-bill.pdf");
      const blob = await response.blob();
      // The sample is a made-up PDF with a text layer: always read it on the device.
      if (await readOnDevice([new File([blob], "Sample bill (made up).pdf", { type: "application/pdf" })])) dispatch({ type: "goTo", step: "review" });
    } catch {
      setError("We couldn't load the sample bill. Check your connection and try again.");
    }
  }, [readOnDevice]);

  // Fetch the next step's code while the person is busy with this one.
  useEffect(() => {
    if (reading || state.documents.length > 0) void loadReview();
    if (state.step === "review") void loadQuestions();
    if (state.step === "review" || state.step === "questions") void loadResults();
    if (state.step === "results") void loadAct();
  }, [reading, state.documents.length, state.step]);

  // Read ?sample=1 in the browser, so the page itself can be fully prerendered.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("sample") !== "1") return;
    // Start after the first paint, once, even when React runs effects twice in development.
    const timer = window.setTimeout(() => {
      if (sampleStarted.current) return;
      sampleStarted.current = true;
      void onSample();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [onSample]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 md:py-12">
      <StepHeader step={state.step} headingRef={headingRef} intro={INTROS[state.step]} />

      {cases.openError ? (
        <p role="alert" className="mt-6 rounded-md border border-danger/40 bg-danger-soft p-4">
          {cases.openError}
        </p>
      ) : null}
      {cases.locked ? <UnlockCard onUnlock={cases.unlock} /> : null}
      {!cases.locked && state.step !== "add" && state.documents.length > 0 ? (
        <SavePanel saved={cases.saved} status={cases.status} defaultName={defaultCaseName(state.documents)} onSave={cases.save} />
      ) : null}

      {state.step === "add" && !cases.locked ? (
        <AddStep
          documents={state.documents}
          reading={reading}
          error={error}
          onFiles={onFiles}
          onPaste={onPaste}
          onManual={() => {
            dispatch({ type: "addDocument", document: manualDocument() });
            dispatch({ type: "goTo", step: "review" });
          }}
          onSample={onSample}
          onRemove={(docId) => {
            photoPages.current.delete(docId);
            setPageableDocs((ids) => ids.filter((id) => id !== docId));
            dispatch({ type: "removeDocument", docId });
          }}
          onCancel={() => cancelRef.current?.()}
          onContinue={() => dispatch({ type: "goTo", step: "review" })}
          photoCheck={photoCheck ? { problems: photoCheck.problems, target: photoCheck.target } : null}
          onUseAnyway={onUseAnyway}
          onDismissCheck={() => setPhotoCheck(null)}
          pageableDocs={pageableDocs}
          onAddPage={onAddPage}
          choice={
            choice
              ? {
                  name: choice.files.map((f) => f.name).join(", "),
                  count: choice.files.length,
                  recommended: choice.files.every(isPdf) ? "device" : "claude",
                }
              : null
          }
          onChoose={onChoose}
          onCancelChoice={() => setChoice(null)}
        />
      ) : null}

      {state.step === "review" ? (
        <ReviewStep
          documents={state.documents}
          dispatch={dispatch}
          undo={state.undo}
          onBack={() => dispatch({ type: "goTo", step: "add" })}
          onContinue={() => dispatch({ type: "goTo", step: "questions" })}
        />
      ) : null}

      {state.step === "questions" ? (
        <QuestionsStep
          documents={state.documents}
          answers={state.answers}
          dispatch={dispatch}
          onBack={() => dispatch({ type: "goTo", step: "review" })}
          onContinue={() => dispatch({ type: "goTo", step: "results" })}
        />
      ) : null}

      {state.step === "results" ? (
        <ResultsStep
          documents={state.documents}
          answers={state.answers}
          onBack={() => dispatch({ type: "goTo", step: "questions" })}
          onAct={(step) => {
            setActFocus(step);
            dispatch({ type: "goTo", step: "act" });
          }}
        />
      ) : null}

      {state.step === "act" ? (
        <ActStep
          documents={state.documents}
          answers={state.answers}
          initial={actFocus}
          onBack={() => dispatch({ type: "goTo", step: "results" })}
          initialValues={cases.saved?.case.letters[0]?.values}
          onValues={cases.saveLetterValues}
          onEvent={cases.addEvent}
          onReminders={cases.syncReminders}
          saved={Boolean(cases.saved)}
        />
      ) : null}
    </div>
  );
}
