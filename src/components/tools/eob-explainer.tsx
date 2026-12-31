"use client";

import { useId, useRef, useState } from "react";
import { formatLongDate } from "@/lib/dates";
import type { CaseDocument, Eob } from "@/lib/model";
import { formatUSD } from "@/lib/money";
import { appealPlan } from "@/lib/rules/denial-01";
import type { Answers } from "@/lib/rules/types";
import { ChoiceQuestion } from "../checker/question-fields";
import { SourceList } from "./result-card";

const COLUMNS: { term: string; meaning: string }[] = [
  { term: "Billed (or charges)", meaning: "What the provider charged. This is their list price, before any discount." },
  { term: "Allowed (or plan's price)", meaning: "The most your plan pays for the service. An in-network provider has agreed to accept this amount in full." },
  { term: "Plan paid", meaning: "What your plan paid the provider." },
  { term: "Deductible, copay and coinsurance", meaning: "Your share of the allowed amount, set by your plan." },
  { term: "Not covered", meaning: "The part your plan won't pay. The remark codes on the EOB explain why." },
  { term: "You owe (patient responsibility)", meaning: "Your total share. For in-network care, this is the most the provider should bill you." },
];

function money(cents: number | undefined) {
  return cents === undefined ? "—" : formatUSD(cents);
}

function Explanation({ doc, eob }: { doc: CaseDocument; eob: Eob }) {
  const id = useId();
  const [coverage, setCoverage] = useState<Answers["coverage"]>();
  const owe = eob.totals.patientResponsibilityCents ?? eob.lines.reduce((s, l) => s + (l.patientResponsibilityCents ?? 0), 0);
  const plan = coverage ? appealPlan(coverage) : null;
  const noticeDate = eob.statementDate;
  const deadline = plan?.deadline && noticeDate ? plan.deadline(noticeDate) : undefined;

  return (
    <div className="space-y-8">
      <section aria-labelledby={`${id}-summary`} className="card p-5 sm:p-6">
        <h2 id={`${id}-summary`} className="text-2xl font-extrabold">
          You owe {formatUSD(owe)} for this claim
        </h2>
        <p className="mt-2 text-lg">
          {eob.insurerName ? `${eob.insurerName} processed ` : "Your plan processed "}
          {eob.providerName ? `a claim from ${eob.providerName}` : "this claim"}
          {eob.claimNumber ? ` (claim ${eob.claimNumber})` : ""}. An EOB isn&apos;t a bill: it shows what the plan paid and what&apos;s left for you.
        </p>
        <dl className="mt-4 grid gap-3 sm:grid-cols-4">
          {[
            ["Billed", eob.totals.billedCents],
            ["Allowed", eob.totals.allowedCents],
            ["Plan paid", eob.totals.planPaidCents],
            ["You owe", owe],
          ].map(([label, value]) => (
            <div key={label as string} className={`rounded-md p-3 ${label === "You owe" ? "bg-highlight-soft" : "bg-paper"}`}>
              <dt className="text-sm font-semibold text-ink-soft">{label}</dt>
              <dd className="font-mono text-xl font-bold tabular">{money(value as number | undefined)}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4">
          {eob.networkStatus === "in"
            ? "The EOB says the provider is in your plan's network. They agreed to the allowed amounts, so their bill shouldn't ask you for more than what you owe here."
            : eob.networkStatus === "out"
              ? "The EOB says the provider is outside your plan's network, so they may bill you more than the allowed amount. The No Surprises Act stops that for emergency care and some other care."
              : "The EOB doesn't say clearly whether the provider is in your network. If they are, their bill shouldn't ask for more than what you owe here."}
        </p>
        {eob.networkStatus === "out" ? (
          <a className="btn btn-secondary mt-3" href="/tools/surprise-bill">
            Check if the No Surprises Act protects you
          </a>
        ) : null}
      </section>

      {eob.denied ? (
        <section aria-labelledby={`${id}-denied`} className="card border-l-4 border-l-primary p-5 sm:p-6">
          <h2 id={`${id}-denied`} className="text-xl font-bold">
            Your plan refused to pay for some of this. You can appeal.
          </h2>
          <div className="mt-4">
            <ChoiceQuestion
              question="What kind of plan is this?"
              why="Appeal deadlines depend on the plan."
              options={[
                { value: "employer_or_marketplace", label: "From a job or bought myself" },
                { value: "medicare_advantage", label: "Medicare Advantage" },
                { value: "original_medicare", label: "Original Medicare" },
                { value: "medicaid", label: "Medicaid" },
                { value: "not_sure", label: "Not sure" },
              ]}
              value={coverage}
              onChange={setCoverage}
            />
          </div>
          {plan ? (
            <>
              <p className="mt-4 text-lg">{plan.summary}</p>
              {deadline ? (
                <p className="mt-3 rounded-md bg-primary-faint px-3 py-2">
                  <strong>
                    {deadline.label} {formatLongDate(deadline.date)}
                  </strong>
                  <span className="block text-sm text-ink-soft">
                    Counting from the date on this EOB ({formatLongDate(noticeDate!)}). If your denial letter has a later date, count from that. {deadline.basis}
                  </span>
                </p>
              ) : null}
              <div className="mt-4 flex flex-wrap gap-2">
                <a className="btn btn-primary" href="/letters?template=insurance-appeal">
                  Write the appeal letter
                </a>
                <a className="btn btn-secondary" href="/letters?script=insurer">
                  What to say when you call
                </a>
              </div>
              <SourceList sources={plan.sources} />
            </>
          ) : null}
        </section>
      ) : null}

      <section aria-labelledby={`${id}-lines`}>
        <h2 id={`${id}-lines`} className="text-xl font-bold">
          Each service
        </h2>
        <ul className="mt-3 space-y-3">
          {eob.lines.map((l) => {
            const share = (l.deductibleCents ?? 0) + (l.copayCents ?? 0) + (l.coinsuranceCents ?? 0);
            return (
              <li key={l.id} className="card p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-semibold">
                    {l.description || "Service"}
                    {l.code ? <span className="ml-2 font-mono text-sm text-ink-soft">{l.code}</span> : null}
                  </p>
                  {l.date ? <p className="text-sm text-ink-soft">{formatLongDate(l.date)}</p> : null}
                </div>
                <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-5">
                  <div>
                    <dt className="text-ink-soft">Billed</dt>
                    <dd className="font-mono tabular">{money(l.billedCents)}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-soft">Allowed</dt>
                    <dd className="font-mono tabular">{money(l.allowedCents)}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-soft">Plan paid</dt>
                    <dd className="font-mono tabular">{money(l.planPaidCents)}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-soft">Your share</dt>
                    <dd className="font-mono tabular">
                      {share > 0 ? formatUSD(share) : "—"}
                      {l.deductibleCents ? <span className="block font-sans text-xs text-ink-soft">{formatUSD(l.deductibleCents)} deductible</span> : null}
                      {l.copayCents ? <span className="block font-sans text-xs text-ink-soft">{formatUSD(l.copayCents)} copay</span> : null}
                      {l.coinsuranceCents ? <span className="block font-sans text-xs text-ink-soft">{formatUSD(l.coinsuranceCents)} coinsurance</span> : null}
                      {l.notCoveredCents ? <span className="block font-sans text-xs text-ink-soft">{formatUSD(l.notCoveredCents)} not covered</span> : null}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-semibold">You owe</dt>
                    <dd className="font-mono font-bold tabular">{money(l.patientResponsibilityCents)}</dd>
                  </div>
                </dl>
                {l.remarkCodes.length ? <p className="mt-2 text-sm text-ink-soft">Remark codes: {l.remarkCodes.join(", ")} (the EOB&apos;s back page explains them)</p> : null}
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby={`${id}-terms`} className="rounded-lg bg-primary-faint p-5">
        <h2 id={`${id}-terms`} className="text-xl font-bold">
          What the columns mean
        </h2>
        <dl className="mt-3 space-y-2">
          {COLUMNS.map((c) => (
            <div key={c.term}>
              <dt className="font-semibold">{c.term}</dt>
              <dd className="text-ink-soft">{c.meaning}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="card p-5">
        <h2 className="text-xl font-bold">Got the bill too?</h2>
        <p className="mt-2">Add the bill and this EOB to the bill checker. It compares them and tells you if the bill asks for more than your EOB says you owe.</p>
        <a className="btn btn-primary mt-3" href="/check">
          Check my bill
        </a>
      </section>
      <p className="text-sm text-ink-soft">Read on this device. {doc.notes.filter((n) => !n.startsWith("This is an Explanation")).join(" ")}</p>
    </div>
  );
}

export function EobExplainer() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [doc, setDoc] = useState<CaseDocument | null>(null);

  const read = async (file: File) => {
    setError(null);
    setDoc(null);
    const { readPdfOnDevice, readPhotosOnDevice } = await import("@/lib/reader/client");
    const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
    const job = isPdf ? readPdfOnDevice(file, setStatus) : readPhotosOnDevice([file], file.name, setStatus);
    try {
      const { document } = await job.promise;
      if (document.kind !== "eob" || !document.eob || document.eob.lines.length === 0) {
        setError("This doesn't look like an Explanation of Benefits, or we couldn't read its table. An EOB comes from your health plan and says \"This is not a bill\". You can also add it to the bill checker and type in what it says you owe.");
      } else setDoc(document);
    } catch {
      setError("We couldn't read that file. Try a PDF from your plan's website, or a clear photo.");
    } finally {
      setStatus("");
    }
  };

  return (
    <div className="space-y-6">
      <div className="card flex flex-col items-start gap-3 p-5 sm:flex-row sm:items-center">
        <input
          ref={fileRef}
          type="file"
          accept="application/pdf,.pdf,image/*"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void read(file);
          }}
        />
        <button type="button" className="btn btn-primary" onClick={() => fileRef.current?.click()}>
          Choose your EOB
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={async () => {
            const blob = await (await fetch("/samples/sample-eob.pdf")).blob();
            void read(new File([blob], "Sample EOB (made up).pdf", { type: "application/pdf" }));
          }}
        >
          Try a sample EOB
        </button>
        <p className="text-sm text-ink-soft">A PDF from your plan&apos;s website works best. It&apos;s read on this device.</p>
      </div>
      <p role="status" aria-live="polite" className="min-h-6">
        {status ? `${status}…` : ""}
      </p>
      {error ? (
        <p role="alert" className="rounded-md border border-danger/40 bg-danger-soft p-4">
          {error}
        </p>
      ) : null}
      {doc?.eob ? <Explanation doc={doc} eob={doc.eob} /> : null}
    </div>
  );
}

