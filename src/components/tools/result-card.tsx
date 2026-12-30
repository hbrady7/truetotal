import { formatLongDate } from "@/lib/dates";
import type { NextStep, Source } from "@/lib/rules/types";
import type { Verdict } from "@/lib/tools/screeners";

const BADGE: Record<Verdict, { label: string; className: string }> = {
  applies: { label: "Protects you", className: "bg-primary text-white" },
  likely: { label: "Likely protects you", className: "bg-primary-soft text-primary-strong" },
  may: { label: "May protect you", className: "bg-highlight-soft text-ink" },
  does_not: { label: "Doesn't apply", className: "bg-paper text-ink border border-rule-strong" },
  unclear: { label: "Not clear", className: "bg-paper text-ink border border-rule-strong" },
};

export function stepHref(step: NextStep): string {
  if (step.kind === "letter") return `/letters?template=${encodeURIComponent(step.template)}`;
  if (step.kind === "call") return `/letters?script=${encodeURIComponent(step.script)}`;
  return step.href;
}

export function SourceList({ sources }: { sources: Source[] }) {
  if (sources.length === 0) return null;
  return (
    <details className="mt-4 rounded-md bg-paper px-4 py-3 text-sm">
      <summary className="cursor-pointer font-semibold">Sources ({sources.length})</summary>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        {sources.map((s) => (
          <li key={s.url + s.title}>
            <a href={s.url} rel="noreferrer" className="text-primary underline [overflow-wrap:anywhere]">
              {s.title}
            </a>{" "}
            <span className="text-ink-soft">(checked {formatLongDate(s.checked)})</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

export function StepLinks({ steps }: { steps: NextStep[] }) {
  if (steps.length === 0) return null;
  return (
    <div className="mt-5 flex flex-wrap gap-2">
      {steps.map((s, i) => (
        <a key={stepHref(s)} href={stepHref(s)} className={`btn ${i === 0 ? "btn-primary" : "btn-secondary"}`}>
          {s.label}
        </a>
      ))}
    </div>
  );
}

/** The answer from a rights screener, with its sources. */
export function ResultCard({ verdict, headline, points, sources, steps, children }: { verdict?: Verdict; headline: string; points: string[]; sources: Source[]; steps: NextStep[]; children?: React.ReactNode }) {
  return (
    <section aria-labelledby="screen-result" aria-live="polite" className="card p-5 sm:p-6">
      {verdict ? <span className={`inline-flex rounded-full px-3 py-1 text-sm font-bold ${BADGE[verdict].className}`}>{BADGE[verdict].label}</span> : null}
      <h2 id="screen-result" className="mt-2 text-2xl font-extrabold">
        {headline}
      </h2>
      <ul className="mt-3 space-y-2 text-lg">
        {points.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
      {children}
      <StepLinks steps={steps} />
      <SourceList sources={sources} />
      <p className="mt-4 text-sm text-ink-soft">General information about your rights, not legal advice.</p>
    </section>
  );
}
