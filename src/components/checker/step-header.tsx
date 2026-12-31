import type { Ref } from "react";
import { STEP_LABELS, STEPS, type Step } from "@/lib/checker/state";

export function StepHeader({ step, headingRef, intro }: { step: Step; headingRef: Ref<HTMLHeadingElement>; intro?: string }) {
  const index = STEPS.indexOf(step);
  return (
    <div>
      <nav aria-label="Steps">
        <ol className="flex gap-1.5" role="list">
          {STEPS.map((s, i) => (
            <li key={s} className="flex-1">
              <span
                className={`block h-1.5 rounded-full ${i < index ? "bg-primary" : i === index ? "bg-primary" : "bg-rule"}`}
                aria-hidden="true"
              />
              <span className="sr-only">
                {STEP_LABELS[s]}
                {i < index ? " (done)" : i === index ? " (current step)" : ""}
              </span>
            </li>
          ))}
        </ol>
      </nav>
      <p className="mt-4 text-sm font-semibold text-ink-soft">
        Step {index + 1} of {STEPS.length}
      </p>
      <h1 ref={headingRef} tabIndex={-1} className="mt-1 text-[2rem] leading-tight font-extrabold focus:outline-none sm:text-4xl">
        {STEP_LABELS[step]}
      </h1>
      {intro ? <p className="mt-3 max-w-2xl text-lg text-ink-soft">{intro}</p> : null}
    </div>
  );
}
