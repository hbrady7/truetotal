"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { formatLongDate } from "@/lib/dates";
import { caseValues } from "@/lib/letters/context";
import { loadPdf, loadReport } from "@/lib/letters/lazy";
import { buildIcs, type Reminder } from "@/lib/letters/ics";
import { letterById, SCRIPTS, scriptById } from "@/lib/letters/library";
import { buildPlan, type PlanStep } from "@/lib/letters/plan";
import { renderDoc } from "@/lib/letters/render";
import type { TemplateVars } from "@/lib/letters/template";
import type { CaseDocument } from "@/lib/model";
import { formatUSD } from "@/lib/money";
import type { Answers, NextStep } from "@/lib/rules/types";
import type { Reminder as CaseReminder, TimelineKind } from "@/lib/storage/schema";
import { Chevron } from "../chevron";
import { LetterBuilder } from "../letters/letter-builder";
import { WhereToComplain } from "../letters/where-to-complain";
import { useCheckResult } from "./use-check-result";

function reminderFor(step: PlanStep, provider: string | undefined): Reminder {
  return {
    date: step.deadline!.date,
    title: `${step.deadline!.label.replace(/ by$/, "")}${provider ? ` (${provider})` : ""}`,
    description: `${step.title}. ${step.deadline!.basis} Made with TrueTotal.`,
  };
}

async function downloadIcs(reminders: Reminder[], name: string) {
  const { downloadBytes } = await loadPdf();
  downloadBytes(buildIcs(reminders), name, "text/calendar");
}

type Primitive = string | number | boolean;

export function ActStep({
  documents,
  answers,
  initial,
  onBack,
  initialValues,
  onValues,
  onEvent,
  onReminders,
  saved = false,
}: {
  documents: CaseDocument[];
  answers: Answers;
  /** A letter or script picked on the results page. */
  initial?: NextStep;
  onBack: () => void;
  /** What the person typed into letters before, from a saved case. */
  initialValues?: Record<string, Primitive>;
  onValues?: (values: Record<string, Primitive>) => void;
  /** For a saved case's timeline. */
  onEvent?: (kind: TimelineKind, text: string) => void;
  /** The plan's deadlines, kept as a saved case's reminders. */
  onReminders?: (reminders: Omit<CaseReminder, "done">[]) => void;
  saved?: boolean;
}) {
  const id = useId();
  const { result, error } = useCheckResult(documents, answers);
  const [letterId, setLetterId] = useState<string | undefined>(initial?.kind === "letter" ? initial.template : undefined);
  const [openScript, setOpenScript] = useState<string | undefined>(initial?.kind === "call" ? initial.script : undefined);
  const [values, setValues] = useState<TemplateVars>(() => ({ ...(initialValues ?? {}) }));
  const [status, setStatus] = useState("");
  const letterRef = useRef<HTMLHeadingElement>(null);
  const scriptsRef = useRef<HTMLHeadingElement>(null);

  const plan = useMemo(() => (result ? buildPlan(result.findings) : []), [result]);
  const base = useMemo(
    () => (result ? caseValues({ documents, findings: result.findings, answers: result.answers, data: result.data }) : {}),
    [documents, result],
  );
  const provider = typeof base.providerName === "string" ? base.providerName : undefined;
  const activeLetter = letterId ?? plan.find((s) => s.letter)?.letter ?? "itemized-bill";
  const scripts = useMemo(() => {
    const planned = plan.flatMap((s) => (s.script ? [s.script] : []));
    return [...SCRIPTS].sort((a, b) => Number(!planned.includes(a.id)) - Number(!planned.includes(b.id)));
  }, [plan]);
  const reminders = plan.filter((s) => s.deadline).map((s) => reminderFor(s, provider));

  // A saved case keeps the plan's deadlines as reminders, and what the person typed into letters.
  useEffect(() => {
    if (!result || !onReminders) return;
    onReminders(plan.filter((s) => s.deadline).map((s) => ({ id: s.id, date: s.deadline!.date, title: `${s.deadline!.label.replace(/ by$/, "")}: ${s.title}`, basis: s.deadline!.basis })));
  }, [result, plan, onReminders]);
  useEffect(() => {
    if (!onValues) return;
    const timer = window.setTimeout(() => {
      const typed = Object.fromEntries(Object.entries(values).filter((e): e is [string, Primitive] => ["string", "number", "boolean"].includes(typeof e[1])));
      onValues(typed);
    }, 600);
    return () => window.clearTimeout(timer);
  }, [values, onValues]);

  // Coming from a finding's button: go straight to that letter or script.
  useEffect(() => {
    if (!result || !initial) return;
    const target = initial.kind === "call" ? scriptsRef.current : letterRef.current;
    target?.scrollIntoView({ block: "start" });
    target?.focus();
  }, [result, initial]);

  const goToLetter = (letter: string) => {
    setLetterId(letter);
    requestAnimationFrame(() => {
      letterRef.current?.scrollIntoView({ block: "start" });
      letterRef.current?.focus();
    });
  };

  const goToScript = (script: string) => {
    setOpenScript(script);
    requestAnimationFrame(() => {
      document.getElementById(`${id}-script-${script}`)?.scrollIntoView({ block: "start" });
    });
  };

  const downloadReport = async () => {
    if (!result) return;
    const [{ renderPdf, downloadBytes }, { reportBlocks }] = await Promise.all([loadPdf(), loadReport()]);
    downloadBytes(await renderPdf(reportBlocks(documents, result.findings, result.prices), { title: "Bill check report", footer: "TrueTotal: possible issues, not legal or medical advice." }), "bill-check-report.pdf", "application/pdf");
    setStatus("Downloaded the report.");
    onEvent?.("report", "Downloaded the bill check report");
  };

  if (error) {
    return (
      <p role="alert" className="mt-8 rounded-md border border-danger/40 bg-danger-soft p-4">
        {error}
      </p>
    );
  }
  if (!result) {
    return (
      <p role="status" aria-live="polite" className="mt-8 flex items-center gap-3 text-lg">
        <span aria-hidden="true" className="size-5 shrink-0 animate-spin rounded-full border-[3px] border-primary-soft border-t-primary" />
        Putting your plan together…
      </p>
    );
  }

  return (
    <div className="mt-8 space-y-12">
      <section aria-labelledby={`${id}-plan`}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id={`${id}-plan`} className="text-2xl font-extrabold">
            Your plan
          </h2>
          {reminders.length > 0 ? (
            <button type="button" className="btn btn-secondary" onClick={() => downloadIcs(reminders, "bill-deadlines.ics")}>
              Add all deadlines to my calendar
            </button>
          ) : null}
        </div>
        {plan.length === 0 ? (
          <p className="mt-3 max-w-3xl">
            We didn&apos;t find anything that needs a letter. You can still ask for an itemized bill, ask for a lower price, or request your records below.
          </p>
        ) : (
          <ol className="mt-4 space-y-4">
            {plan.map((step, index) => (
              <li key={step.id} className="card p-5">
                <div className="flex gap-4">
                  <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary font-bold text-white">
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-lg font-bold">{step.title}</h3>
                    <p className="mt-1 text-ink-soft">For: {step.covers.join("; ")}</p>
                    {step.amountCents > 0 ? (
                      <p className="mt-1">
                        Possible savings: <span className="font-mono font-bold tabular">{formatUSD(step.amountCents)}</span>
                      </p>
                    ) : null}
                    {step.deadline ? (
                      <p className="mt-2 rounded-md border-l-4 border-primary bg-primary-faint px-3 py-2">
                        <span className="font-bold">
                          {step.deadline.label} {formatLongDate(step.deadline.date)}
                        </span>
                        <span className="block text-sm text-ink-soft">{step.deadline.basis}</span>
                      </p>
                    ) : null}
                    <div className="mt-3 flex flex-wrap gap-2">
                      {step.letter ? (
                        <button type="button" className="btn btn-primary" onClick={() => goToLetter(step.letter!)}>
                          Write the letter
                        </button>
                      ) : null}
                      {step.script ? (
                        <button type="button" className="btn btn-secondary" onClick={() => goToScript(step.script!)}>
                          What to say on the phone
                        </button>
                      ) : null}
                      {step.link ? (
                        <a className="btn btn-secondary" href={step.link.href} target={step.link.href.startsWith("http") ? "_blank" : undefined} rel="noreferrer">
                          {step.link.label}
                        </a>
                      ) : null}
                      {step.deadline ? (
                        <button type="button" className="btn btn-secondary" onClick={() => downloadIcs([reminderFor(step, provider)], `${step.id.replace(/[^a-z0-9]+/g, "-")}.ics`)}>
                          Add to my calendar
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section aria-labelledby={`${id}-letter`}>
        <h2 id={`${id}-letter`} ref={letterRef} tabIndex={-1} className="scroll-mt-6 text-2xl font-extrabold focus:outline-none">
          Write a letter
        </h2>
        <p className="mt-2 max-w-3xl text-ink-soft">
          We filled in what we read from your bill. Add your own details, check the letter, then download it or copy the text.
          {letterById(activeLetter)?.recipient === "none" ? "" : " Letters work best on paper, sent so you can prove they arrived."}
        </p>
        <div className="mt-5">
          <LetterBuilder
            letterId={activeLetter}
            onLetterChange={setLetterId}
            base={base}
            values={values}
            onValues={(patch) => setValues((v) => ({ ...v, ...patch }))}
            onUsed={(how, title) => onEvent?.("letter", `${how === "downloaded" ? "Downloaded" : "Copied"} the letter: ${title}`)}
          />
          {saved ? <p className="mt-3 text-sm text-ink-soft">What you type is saved with this case on this device, so you won&apos;t have to type it again.</p> : null}
        </div>
      </section>

      <section aria-labelledby={`${id}-scripts`}>
        <h2 id={`${id}-scripts`} ref={scriptsRef} tabIndex={-1} className="scroll-mt-6 text-2xl font-extrabold focus:outline-none">
          What to say on the phone
        </h2>
        <div className="mt-4 space-y-3">
          {scripts.map((script) => (
            <details
              key={script.id}
              id={`${id}-script-${script.id}`}
              open={openScript === script.id}
              onToggle={(e) => {
                const open = (e.currentTarget as HTMLDetailsElement).open;
                if (open && openScript !== script.id) setOpenScript(script.id);
              }}
              className="group card scroll-mt-6 p-5"
            >
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
                <span>
                  <span className="block text-lg font-bold">{script.title}</span>
                  <span className="block text-ink-soft">{script.summary}</span>
                </span>
                <Chevron />
              </summary>
              <p className="mt-3 whitespace-pre-wrap leading-relaxed">{renderDoc(scriptById(script.id)!, { ...base, ...values }).text}</p>
            </details>
          ))}
        </div>
      </section>

      <section aria-labelledby={`${id}-complain`}>
        <h2 id={`${id}-complain`} className="text-2xl font-extrabold">
          Where to complain
        </h2>
        <p className="mt-2 max-w-3xl text-ink-soft">If the billing office won&apos;t fix a problem, these offices can help. Filing is free.</p>
        <div className="mt-4">
          <WhereToComplain state={result.data.state} />
        </div>
      </section>

      <section aria-labelledby={`${id}-report`} className="card p-5 sm:p-6">
        <h2 id={`${id}-report`} className="text-xl font-bold">
          Keep a record
        </h2>
        <p className="mt-2 max-w-3xl text-ink-soft">Download a report of everything we found, with how we worked out each amount and the sources. It&apos;s made on this device.</p>
        <button type="button" className="btn btn-secondary mt-4" onClick={downloadReport}>
          Download the report (PDF)
        </button>
        <p role="status" aria-live="polite" className="mt-2 min-h-6 text-sm">
          {status}
        </p>
      </section>

      <div className="flex flex-col-reverse gap-3 border-t border-rule pt-6 sm:flex-row sm:justify-between">
        <button type="button" className="btn btn-secondary" onClick={onBack}>
          Back to what we found
        </button>
      </div>
    </div>
  );
}
