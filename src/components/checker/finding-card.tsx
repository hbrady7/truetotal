import Link from "next/link";
import { formatLongDate, todayLocal } from "@/lib/dates";
import type { BillLine } from "@/lib/model";
import { formatUSD } from "@/lib/money";
import { totalImpact } from "@/lib/rules/engine";
import { CONFIDENCE_LABELS, type Confidence, type Finding, type NextStep } from "@/lib/rules/types";

const BADGE: Record<Confidence, string> = {
  likely_mistake: "bg-highlight text-ink",
  worth_asking: "bg-highlight-soft text-ink border border-money/40",
  your_rights: "bg-primary-soft text-primary-strong",
  good_to_know: "bg-paper text-ink-soft border border-rule",
  next_step: "bg-primary-faint text-primary-strong border border-primary/30",
};

export function FindingCard({
  finding,
  lines,
  onNextStep,
}: {
  finding: Finding;
  lines: Map<string, BillLine>;
  /** Inside the checker, letters and scripts open in the "Take action" step instead of a new page. */
  onNextStep?: (step: NextStep) => void;
}) {
  const impact = totalImpact(finding);
  const counted = finding.confidence === "likely_mistake" || finding.confidence === "worth_asking";
  const evidenceLines = finding.evidence.flatMap((e) => e.lineIds).map((id) => lines.get(id)).filter((l): l is BillLine => Boolean(l));
  return (
    <article className="card p-5 sm:p-6" aria-labelledby={`${finding.id}-title`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <span className={`inline-flex rounded-full px-3 py-1 text-sm font-bold ${BADGE[finding.confidence]}`}>{CONFIDENCE_LABELS[finding.confidence]}</span>
        {counted && impact > 0 ? (
          <p className="text-right">
            <span className="block text-sm text-ink-soft">Possible savings</span>
            <span className="mark-money font-mono text-xl tabular">{formatUSD(impact)}</span>
          </p>
        ) : !counted && finding.impactOtherCents > 0 ? (
          <p className="text-right">
            <span className="block text-sm text-ink-soft">Amount in question</span>
            <span className="font-mono text-xl font-bold tabular">{formatUSD(finding.impactOtherCents)}</span>
          </p>
        ) : null}
      </div>
      <h3 id={`${finding.id}-title`} className="mt-3 text-xl font-bold">
        {finding.title}
      </h3>
      <p className="mt-2">{finding.summary}</p>

      {finding.deadline ? (
        <p className="mt-4 rounded-md border-l-4 border-primary bg-primary-faint px-4 py-3">
          <span className="block font-bold">
            {finding.deadline.label} {formatLongDate(finding.deadline.date)}
            {finding.deadline.date < todayLocal() ? " (this date may have passed)" : ""}
          </span>
          <span className="block text-sm text-ink-soft">{finding.deadline.basis}</span>
        </p>
      ) : null}

      {finding.ruleId === "PRICE-01" ? (
        <p className="mt-3">
          <a href="#fair-price-check">See every charge in the fair price check</a>
        </p>
      ) : null}

      {evidenceLines.length > 0 && finding.ruleId !== "PRICE-01" ? (
        <ul className="mt-4 divide-y divide-rule rounded-md border border-rule" aria-label="Lines on your bill">
          {evidenceLines.map((line) => {
            const lineImpact = finding.impactByLine[line.id];
            return (
              <li key={line.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <span className="min-w-0">
                  <span className="text-ink-soft">{line.date ? formatLongDate(line.date) : "No date"}</span>
                  {line.code ? <span className="font-mono text-ink-soft"> · {line.code}</span> : null}
                  <span className="block truncate font-semibold">{line.description || "Charge"}</span>
                </span>
                <span className={`shrink-0 font-mono tabular ${lineImpact ? "mark-money" : ""}`}>{formatUSD(line.amountCents)}</span>
              </li>
            );
          })}
        </ul>
      ) : null}

      <dl className="mt-4 space-y-3">
        <div>
          <dt className="font-bold">Why it matters</dt>
          <dd className="text-ink-soft">{finding.why}</dd>
        </div>
        <div>
          <dt className="font-bold">How sure we are</dt>
          <dd className="text-ink-soft">{finding.confidenceReason}</dd>
        </div>
        <div>
          <dt className="font-bold">How we got the amount</dt>
          <dd className="text-ink-soft">{finding.impactExplanation}</dd>
        </div>
      </dl>

      <details className="group mt-4 rounded-md bg-primary-faint px-4 py-2">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 font-semibold text-primary-strong [&::-webkit-details-marker]:hidden">
          Rule and sources
          <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5 shrink-0 transition-transform group-open:rotate-180">
            <path d="M5 7.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </summary>
        <div className="pb-2 text-sm">
          <p className="text-ink-soft">
            Rule {finding.ruleId} (version {finding.ruleVersion})
            {finding.dataVersions.length ? `, data: ${finding.dataVersions.join(", ")}` : ""}.
          </p>
          <ul className="mt-2 space-y-1">
            {finding.sources.map((source) => (
              <li key={source.url}>
                <a href={source.url} rel="noreferrer" target="_blank">
                  {source.title}
                </a>{" "}
                <span className="text-ink-soft">(checked {formatLongDate(source.checked)})</span>
              </li>
            ))}
          </ul>
        </div>
      </details>

      {finding.nextSteps.length > 0 ? (
        <div className="mt-4 flex flex-wrap gap-3">
          {finding.nextSteps.map((step) =>
            onNextStep && step.kind !== "info" ? (
              <button key={step.label} type="button" className={`btn ${step.kind === "letter" ? "btn-primary" : "btn-secondary"}`} onClick={() => onNextStep(step)}>
                {step.label}
              </button>
            ) : step.kind === "letter" ? (
              <Link key={step.label} href={`/letters?template=${step.template}`} prefetch={false} className="btn btn-primary">
                {step.label}
              </Link>
            ) : step.kind === "call" ? (
              <Link key={step.label} href={`/letters?script=${step.script}`} prefetch={false} className="btn btn-secondary">
                {step.label}
              </Link>
            ) : (
              <a key={step.label} href={step.href} className="btn btn-secondary">
                {step.label}
              </a>
            ),
          )}
        </div>
      ) : null}
    </article>
  );
}
