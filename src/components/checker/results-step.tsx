"use client";

import { useEffect, useMemo, useState } from "react";
import { pruneAnswers } from "@/lib/checker/questions";
import { browserFetcher, loadRuleData } from "@/lib/data/loader";
import { billSummary } from "@/lib/explain/summary";
import type { BillLine, CaseDocument } from "@/lib/model";
import { formatUSD } from "@/lib/money";
import { runRules, summarize, type SavingsSummary } from "@/lib/rules/engine";
import { fairPriceRows, FAR_ABOVE_RATIO, type FairPriceRow } from "@/lib/rules/price-01";
import type { Answers, Finding } from "@/lib/rules/types";
import { FindingCard } from "./finding-card";

type Result = { findings: Finding[]; savings: SavingsSummary; prices: FairPriceRow[]; summary: string[] };

export function ResultsStep({
  documents,
  answers,
  onBack,
}: {
  documents: CaseDocument[];
  answers: Answers;
  onBack: () => void;
}) {
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        // Answers to questions that no longer apply never reach the checks.
        const c = { documents, answers: pruneAnswers(documents, answers) };
        const data = await loadRuleData(c, browserFetcher);
        const findings = runRules(c, data);
        const savings = summarize(findings, documents);
        const prices = fairPriceRows({ case: c, data });
        if (!cancelled) setResult({ findings, savings, prices, summary: billSummary(documents, findings, savings) });
      } catch {
        if (!cancelled) setError("We couldn't load the data we check bills against. Check your connection and try again.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [documents, answers]);

  const lines = useMemo(() => {
    const map = new Map<string, BillLine>();
    for (const doc of documents) for (const line of doc.lines) map.set(line.id, line);
    return map;
  }, [documents]);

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
        <span aria-hidden="true" className="size-5 animate-spin rounded-full border-[3px] border-primary-soft border-t-primary" />
        Checking your bill against Medicare&apos;s coding rules and prices…
      </p>
    );
  }

  const actionable = result.findings.filter((f) => f.confidence === "likely_mistake" || f.confidence === "worth_asking");
  const rights = result.findings.filter((f) => f.confidence === "your_rights");
  const others = result.findings.filter((f) => f.confidence === "good_to_know" || f.confidence === "next_step");
  const priced = result.prices.filter((p) => p.ratio >= 1.5).sort((a, b) => b.ratio - a.ratio);

  return (
    <div className="mt-8 space-y-10">
      <section aria-labelledby="results-heading" className="card overflow-hidden">
        <div className="p-6 sm:p-8">
          <h2 id="results-heading" className="text-2xl font-extrabold sm:text-3xl">
            {actionable.length === 0
              ? "We didn't find any of the problems we check for"
              : `We found ${actionable.length} ${actionable.length === 1 ? "thing" : "things"} worth a closer look`}
          </h2>
          {actionable.length > 0 ? (
            <>
              <p className="mt-3 text-lg">
                {result.savings.likelyCents > 0 ? (
                  <>
                    About <span className="mark-money font-mono tabular">{formatUSD(result.savings.likelyCents)}</span> in likely mistakes
                    {result.savings.worthAskingCents > 0 ? (
                      <>
                        , plus <span className="font-mono font-bold text-money tabular">{formatUSD(result.savings.worthAskingCents)}</span> worth asking about
                      </>
                    ) : null}
                    .
                  </>
                ) : result.savings.worthAskingCents > 0 ? (
                  <>
                    Up to <span className="font-mono font-bold text-money tabular">{formatUSD(result.savings.worthAskingCents)}</span> is worth asking the billing office about.
                  </>
                ) : (
                  "None of them has a dollar amount yet."
                )}
              </p>
              <ul className="mt-5 flex flex-wrap gap-2 text-sm" aria-label="Findings by type">
                {result.savings.counts.likely > 0 ? (
                  <li className="rounded-full bg-highlight px-3 py-1 font-semibold">
                    {result.savings.counts.likely} likely {result.savings.counts.likely === 1 ? "mistake" : "mistakes"}
                  </li>
                ) : null}
                {result.savings.counts.worthAsking > 0 ? (
                  <li className="rounded-full border border-money/40 bg-highlight-soft px-3 py-1 font-semibold">
                    {result.savings.counts.worthAsking} worth asking about
                  </li>
                ) : null}
              </ul>
              <p className="mt-4 text-sm text-ink-soft">
                Possible savings if the billing office agrees. Each charge is counted once. Medicare prices aren&apos;t included.
                {result.savings.capped ? " The total is limited to what your bills ask you to pay, plus what you've paid." : ""}
              </p>
            </>
          ) : (
            <p className="mt-3 text-lg text-ink-soft">That doesn&apos;t prove every charge is right. Look over the summary and the fair price check below.</p>
          )}
        </div>
        <p className="border-t border-rule bg-paper px-6 py-3 text-sm font-semibold sm:px-8">These are possible issues, not legal or medical advice.</p>
      </section>

      <section aria-labelledby="summary-heading">
        <h2 id="summary-heading" className="text-2xl font-extrabold">
          Your bill in plain English
        </h2>
        <div className="mt-3 max-w-3xl space-y-3 text-lg">
          {result.summary.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </div>
      </section>

      {actionable.length > 0 ? (
        <section aria-labelledby="findings-heading">
          <h2 id="findings-heading" className="text-2xl font-extrabold">
            What we found
          </h2>
          <div className="mt-4 space-y-5">
            {actionable.map((f) => (
              <FindingCard key={f.id} finding={f} lines={lines} />
            ))}
          </div>
        </section>
      ) : null}

      {rights.length > 0 ? (
        <section aria-labelledby="rights-heading">
          <h2 id="rights-heading" className="text-2xl font-extrabold">
            Your rights
          </h2>
          <p className="mt-2 max-w-3xl text-ink-soft">Protections that may apply to you, with deadlines where there are any.</p>
          <div className="mt-4 space-y-5">
            {rights.map((f) => (
              <FindingCard key={f.id} finding={f} lines={lines} />
            ))}
          </div>
        </section>
      ) : null}

      {others.length > 0 ? (
        <section aria-labelledby="more-heading">
          <h2 id="more-heading" className="text-2xl font-extrabold">
            Also good to know
          </h2>
          <div className="mt-4 space-y-5">
            {others.map((f) => (
              <FindingCard key={f.id} finding={f} lines={lines} />
            ))}
          </div>
        </section>
      ) : null}

      {priced.length > 0 ? (
        <section id="fair-price-check" aria-labelledby="prices-heading" className="card scroll-mt-6 p-6 sm:p-8">
          <h2 id="prices-heading" className="text-2xl font-extrabold">
            Fair price check
          </h2>
          <p className="mt-2 max-w-3xl text-ink-soft">
            What Medicare pays for the same services, as context when you ask for a lower price. These aren&apos;t mistakes and aren&apos;t counted as savings.
          </p>
          {/* Phones: a stacked list, so nothing scrolls sideways. */}
          <ul className="mt-4 divide-y divide-rule border-y border-rule sm:hidden" aria-label="Your charges compared with what Medicare pays">
            {priced.map((row) => (
              <li key={row.lineId} className="py-3">
                <p className="font-semibold">{row.name}</p>
                <p className="mt-1 text-sm">
                  Your charge <span className="font-mono tabular">{formatUSD(row.chargedCents)}</span> · Medicare pays{" "}
                  <span className="font-mono tabular">{formatUSD(row.medicareCents)}</span> ·{" "}
                  <span className={`font-mono tabular ${row.ratio >= FAR_ABOVE_RATIO ? "font-bold" : ""}`}>{row.ratio.toFixed(1)}× more</span>
                </p>
                <p className="text-xs text-ink-soft">{row.basis}</p>
              </li>
            ))}
          </ul>
          <table className="mt-4 hidden w-full border-collapse text-left sm:table">
            <caption className="sr-only">Your charges compared with what Medicare pays</caption>
            <thead>
              <tr className="border-b-2 border-ink">
                <th scope="col" className="py-2 pr-3">
                  Service
                </th>
                <th scope="col" className="py-2 pr-3 text-right">
                  Your charge
                </th>
                <th scope="col" className="py-2 pr-3 text-right">
                  Medicare pays
                </th>
                <th scope="col" className="py-2 text-right">
                  Times more
                </th>
              </tr>
            </thead>
            <tbody>
              {priced.map((row) => (
                <tr key={row.lineId} className="border-b border-rule align-top">
                  <th scope="row" className="py-2 pr-3 font-normal">
                    {row.name}
                    <span className="block text-xs text-ink-soft">{row.basis}</span>
                  </th>
                  <td className="py-2 pr-3 text-right font-mono tabular">{formatUSD(row.chargedCents)}</td>
                  <td className="py-2 pr-3 text-right font-mono tabular">{formatUSD(row.medicareCents)}</td>
                  <td className={`py-2 text-right font-mono tabular ${row.ratio >= FAR_ABOVE_RATIO ? "font-bold" : ""}`}>{row.ratio.toFixed(1)}×</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}

      <div className="flex flex-col-reverse gap-3 border-t border-rule pt-6 sm:flex-row sm:justify-between">
        <button type="button" className="btn btn-secondary" onClick={onBack}>
          Back to your bill
        </button>
      </div>
    </div>
  );
}
