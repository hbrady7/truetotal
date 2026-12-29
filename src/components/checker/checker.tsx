"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { checkerReducer, initialState, manualDocument, type Step } from "@/lib/checker/state";
import { ReadError, readPdfOnDevice, readTextOnDevice } from "@/lib/reader/client";
import type { NextStep } from "@/lib/rules/types";
import { AddStep } from "./add-step";
import { StepHeader } from "./step-header";

function StepLoading() {
  return (
    <p role="status" aria-live="polite" className="mt-8 flex items-center gap-3 text-lg">
      <span aria-hidden="true" className="size-5 animate-spin rounded-full border-[3px] border-primary-soft border-t-primary" />
      Loading the next step…
    </p>
  );
}

// Later steps load only when needed, so the checker opens quickly on phones.
const ReviewStep = dynamic(() => import("./review-step").then((m) => m.ReviewStep), { loading: () => <StepLoading /> });
const ActStep = dynamic(() => import("./act-step").then((m) => m.ActStep), { loading: () => <StepLoading /> });
const QuestionsStep = dynamic(() => import("./questions-step").then((m) => m.QuestionsStep), { loading: () => <StepLoading /> });
const ResultsStep = dynamic(() => import("./results-step").then((m) => m.ResultsStep), { loading: () => <StepLoading /> });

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

  const readFile = useCallback(async (file: File) => {
    const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
    if (!isPdf) {
      setError(
        file.type.startsWith("image/")
          ? `Reading photos is coming soon. For now, add a PDF, paste the text of your bill, or type the lines in. (${file.name})`
          : `${file.name} isn't a PDF. Add a PDF of your bill, paste its text, or type the lines in.`,
      );
      return false;
    }
    setReading({ name: file.name, message: "Getting ready" });
    const job = readPdfOnDevice(file, (message) => setReading({ name: file.name, message }));
    cancelRef.current = job.cancel;
    try {
      const { document } = await job.promise;
      dispatch({ type: "addDocument", document });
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

  const onFiles = useCallback(
    async (files: File[]) => {
      setError(null);
      let added = 0;
      for (const file of files) if (await readFile(file)) added += 1;
      if (added > 0 && files.length === added) dispatch({ type: "goTo", step: "review" });
    },
    [readFile],
  );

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
      await onFiles([new File([blob], "Sample bill (made up).pdf", { type: "application/pdf" })]);
    } catch {
      setError("We couldn't load the sample bill. Check your connection and try again.");
    }
  }, [onFiles]);

  // Fetch the next step's code while the person is busy with this one.
  useEffect(() => {
    if (reading || state.documents.length > 0) void import("./review-step");
    if (state.step === "review") void import("./questions-step");
    if (state.step === "review" || state.step === "questions") void import("./results-step");
    if (state.step === "results") void import("./act-step");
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

      {state.step === "add" ? (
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
          onRemove={(docId) => dispatch({ type: "removeDocument", docId })}
          onCancel={() => cancelRef.current?.()}
          onContinue={() => dispatch({ type: "goTo", step: "review" })}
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
        <ActStep documents={state.documents} answers={state.answers} initial={actFocus} onBack={() => dispatch({ type: "goTo", step: "results" })} />
      ) : null}
    </div>
  );
}
