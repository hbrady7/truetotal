"use client";

import { useId } from "react";
import type { CheckerAction } from "@/lib/checker/state";
import { formatLongDate } from "@/lib/dates";
import type { CaseDocument, Eob } from "@/lib/model";
import { formatUSD } from "@/lib/money";
import { MoneyQuestion } from "./question-fields";

const NETWORK: { value: Eob["networkStatus"]; label: string }[] = [
  { value: "in", label: "In network" },
  { value: "out", label: "Out of network" },
  { value: "unknown", label: "Doesn't say" },
];

const money = (cents: number | undefined) => (cents === undefined ? "—" : formatUSD(cents));

/** What we read from an Explanation of Benefits, with the few facts the checks use made editable. */
export function EobReview({ doc, dispatch }: { doc: CaseDocument; dispatch: (action: CheckerAction) => void }) {
  const id = useId();
  const eob = doc.eob ?? { networkStatus: "unknown" as const, lines: [], totals: {} };
  const update = (patch: Partial<Omit<Eob, "lines">>) => dispatch({ type: "updateEob", docId: doc.id, patch });
  return (
    <div className="space-y-5">
      <dl className="card grid gap-x-6 gap-y-2 p-5 sm:grid-cols-[auto_1fr]">
        <dt className="font-semibold">Plan</dt>
        <dd>{eob.insurerName ?? "Not shown"}</dd>
        <dt className="font-semibold">Provider</dt>
        <dd>{eob.providerName ?? "Not shown"}</dd>
        <dt className="font-semibold">Claim number</dt>
        <dd className="font-mono">{eob.claimNumber ?? "Not shown"}</dd>
        <dt className="font-semibold">Date on the EOB</dt>
        <dd>{eob.statementDate ? formatLongDate(eob.statementDate) : "Not shown"}</dd>
      </dl>

      <div className="card space-y-6 p-5">
        <fieldset>
          <legend className="text-lg font-bold">Network status on the EOB</legend>
          <div className="mt-3 flex flex-wrap gap-2">
            {NETWORK.map((option) => (
              <label
                key={option.value}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-rule-strong bg-card px-3 py-2 has-checked:border-primary has-checked:bg-primary-faint has-checked:font-semibold"
              >
                <input
                  type="radio"
                  name={`${id}-network`}
                  className="size-5 accent-primary"
                  checked={eob.networkStatus === option.value}
                  onChange={() => update({ networkStatus: option.value })}
                />
                {option.label}
              </label>
            ))}
          </div>
        </fieldset>
        <MoneyQuestion
          label="What the EOB says you owe"
          why="Often called “What you owe”, “Your share” or “Patient responsibility”. We compare it with your bill."
          value={eob.totals.patientResponsibilityCents}
          onChange={(cents) => update({ totals: { patientResponsibilityCents: cents } })}
        />
        <label className="flex min-h-11 cursor-pointer items-center gap-3">
          <input type="checkbox" className="size-5 accent-primary" checked={Boolean(eob.denied)} onChange={(e) => update({ denied: e.target.checked })} />
          <span>The plan denied this claim (it paid nothing)</span>
        </label>
      </div>

      {eob.lines.length > 0 ? (
        <div>
          <h3 className="text-xl font-bold">Services on the EOB</h3>
          <ul className="card mt-3 divide-y divide-rule" aria-label={`Services on ${doc.name}`}>
            {eob.lines.map((line) => (
              <li key={line.id} className="grid gap-1 px-4 py-3 sm:grid-cols-[1fr_auto]">
                <span>
                  <span className="text-ink-soft">{line.date ? formatLongDate(line.date) : "No date"}</span>
                  {line.code ? <span className="font-mono text-ink-soft"> · {line.code}</span> : null}
                  <span className="block font-semibold">{line.description || "Service"}</span>
                </span>
                <span className="text-sm sm:text-right">
                  Billed <span className="font-mono tabular">{money(line.billedCents)}</span> · Plan paid{" "}
                  <span className="font-mono tabular">{money(line.planPaidCents)}</span> · You owe{" "}
                  <span className="font-mono font-bold tabular">{money(line.patientResponsibilityCents)}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
