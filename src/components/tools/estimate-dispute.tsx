"use client";

import { useEffect, useId, useState } from "react";
import { formatLongDate } from "@/lib/dates";
import { formatUSD } from "@/lib/money";
import { SOURCES } from "@/lib/rules/sources";
import { compareEstimate, type EstimateRow, NSA_HELP_DESK } from "@/lib/tools/screeners";
import { DateQuestion, MoneyQuestion } from "../checker/question-fields";
import { SourceList, StepLinks } from "./result-card";

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function EstimateDisputeTool() {
  const id = useId();
  const [rows, setRows] = useState<EstimateRow[]>([{ provider: "" }]);
  const [firstBill, setFirstBill] = useState<string | undefined>();
  const [now, setNow] = useState<string | null>(null);
  const [copied, setCopied] = useState("");
  // Today's date is read in the browser, so the page itself can be prerendered.
  useEffect(() => {
    const timer = window.setTimeout(() => setNow(today()), 0);
    return () => window.clearTimeout(timer);
  }, []);
  const update = (i: number, patch: Partial<EstimateRow>) => setRows((r) => r.map((row, j) => (j === i ? { ...row, ...patch } : row)));
  const result = now ? compareEstimate(rows, firstBill, now) : null;
  const any = result?.rows.some((r) => r.canDispute);

  return (
    <div className="space-y-8">
      <div className="rounded-lg bg-primary-faint p-5">
        <p className="text-lg">
          This is for people who are <strong>uninsured or paying without insurance</strong>. Before scheduled care, providers must give you a written Good
          Faith Estimate. If a provider&apos;s bill is <strong>$400 or more</strong> above its estimate, you can dispute it within <strong>120 days</strong>{" "}
          of getting the first bill.
        </p>
      </div>

      <section aria-labelledby={`${id}-providers`}>
        <h2 id={`${id}-providers`} className="text-xl font-bold">
          Each provider&apos;s estimate and bill
        </h2>
        <p className="mt-1 text-ink-soft">The $400 rule is checked for each provider on its own (for example, the hospital and the surgeon).</p>
        <div className="mt-4 space-y-4">
          {rows.map((row, i) => (
            <fieldset key={i} className="card grid gap-4 p-4 sm:grid-cols-3">
              <legend className="sr-only">Provider {i + 1}</legend>
              <div>
                <label htmlFor={`${id}-name-${i}`} className="block text-lg font-bold">
                  Provider
                </label>
                <input id={`${id}-name-${i}`} className="mt-2 w-full rounded-md border border-rule-strong bg-card px-3 py-2.5" value={row.provider} placeholder={`Provider ${i + 1}`} onChange={(e) => update(i, { provider: e.target.value })} />
              </div>
              <MoneyQuestion label="Estimate" why="The total on the Good Faith Estimate." value={row.estimateCents} onChange={(estimateCents) => update(i, { estimateCents })} />
              <MoneyQuestion label="Billed" why="What this provider's bill charges." value={row.billedCents} onChange={(billedCents) => update(i, { billedCents })} />
              {rows.length > 1 ? (
                <button type="button" className="min-h-11 justify-self-start rounded-md px-2 font-semibold text-primary underline sm:col-span-3" onClick={() => setRows((r) => r.filter((_, j) => j !== i))}>
                  Remove<span className="sr-only"> provider {i + 1}</span>
                </button>
              ) : null}
            </fieldset>
          ))}
        </div>
        <button type="button" className="btn btn-secondary mt-4" onClick={() => setRows((r) => [...r, { provider: "" }])}>
          Add another provider
        </button>
      </section>

      <DateQuestion label="When did you get the first bill?" why="The 120 days start then." value={firstBill} onChange={setFirstBill} />

      {result ? (
        <section aria-labelledby={`${id}-result`} aria-live="polite" className="card p-5 sm:p-6">
          <h2 id={`${id}-result`} className="text-2xl font-extrabold">
            {any ? "You can dispute this bill" : "These bills are less than $400 over the estimate"}
          </h2>
          <ul className="mt-4 divide-y divide-rule rounded-md border border-rule">
            {result.rows.map((r, i) => (
              <li key={i} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3">
                <span className="font-semibold">{r.provider}</span>
                <span>
                  {formatUSD(r.billedCents)} billed, {formatUSD(r.estimateCents)} estimated:{" "}
                  <strong className={r.canDispute ? "text-money" : ""}>{r.overCents >= 0 ? `${formatUSD(r.overCents)} more` : `${formatUSD(-r.overCents)} less`}</strong>
                  {r.canDispute ? " (can be disputed)" : ""}
                </span>
              </li>
            ))}
          </ul>
          {result.deadline ? (
            <p className={`mt-4 rounded-md border-l-4 px-3 py-2 ${result.late ? "border-danger bg-danger-soft" : "border-primary bg-primary-faint"}`}>
              <strong>{result.late ? "The 120-day window may have ended on" : "Start the dispute by"} {formatLongDate(result.deadline)}.</strong>
              {result.late ? ` Call the No Surprises Help Desk at ${NSA_HELP_DESK} to ask about your options.` : ""}
            </p>
          ) : (
            <p className="mt-4 text-ink-soft">Add the date you got the first bill to see your deadline.</p>
          )}
          {any ? (
            <div className="mt-4 space-y-2 text-lg">
              <p>Start the federal dispute process online or by calling the No Surprises Help Desk at {NSA_HELP_DESK}. It costs $25; if the decision goes your way, the $25 comes off what you owe.</p>
              <p>While a dispute is going on, the provider can&apos;t send the bill to collections or charge late fees on it.</p>
            </div>
          ) : (
            <p className="mt-4 text-lg">You can still ask the provider to explain the difference or lower the bill.</p>
          )}
          <div className="mt-5 flex flex-wrap gap-2">
            {any ? (
              <a className="btn btn-primary" href="https://nsa-idr.cms.gov/billdisputes/s/" rel="noreferrer">
                Start a dispute (CMS)
              </a>
            ) : null}
            <button
              type="button"
              className="btn btn-secondary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(result.summaryText);
                  setCopied("Copied the summary.");
                } catch {
                  setCopied("Your browser didn't let us copy. Select the summary below instead.");
                }
              }}
            >
              Copy the dispute summary
            </button>
          </div>
          <p role="status" aria-live="polite" className="mt-2 min-h-5 text-sm">
            {copied}
          </p>
          <details className="mt-2">
            <summary className="cursor-pointer font-semibold">See the summary</summary>
            <pre className="mt-2 whitespace-pre-wrap rounded-md bg-paper p-3 text-sm">{result.summaryText}</pre>
          </details>
          <StepLinks steps={[{ kind: "letter", template: "good-faith-estimate-dispute", label: "Write the dispute letter" }]} />
          <SourceList sources={[...result.sources, SOURCES.nsaHelpDesk]} />
          <p className="mt-4 text-sm text-ink-soft">General information about your rights, not legal advice.</p>
        </section>
      ) : null}
    </div>
  );
}
