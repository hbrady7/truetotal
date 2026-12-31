"use client";

import { useId, useState } from "react";
import type { CheckerAction } from "@/lib/checker/state";
import { checkTotals } from "@/lib/checks/totals";
import { parseDate } from "@/lib/dates";
import type { CaseDocument, DocumentKind, Totals } from "@/lib/model";
import { DOCUMENT_KIND_LABELS, DOCUMENT_KINDS, newId } from "@/lib/model/constants";
import { formatUSD, parseMoney } from "@/lib/money";
import { EobReview } from "./eob-review";
import { centsToInput, plural } from "./format";
import { LineItem } from "./line-item";

export function ReviewStep({
  documents,
  dispatch,
  undo,
  onBack,
  onContinue,
}: {
  documents: CaseDocument[];
  dispatch: (action: CheckerAction) => void;
  undo: { line: { description: string } } | null;
  onBack: () => void;
  onContinue: () => void;
}) {
  const [newLineId, setNewLineId] = useState<string | null>(null);
  return (
    <div className="mt-8 space-y-10">
      {documents.map((doc) => (
        <DocumentReview
          key={doc.id}
          doc={doc}
          dispatch={dispatch}
          newLineId={newLineId}
          onAddLine={() => {
            const id = newId("line");
            setNewLineId(id);
            dispatch({ type: "addLine", docId: doc.id, lineId: id });
          }}
        />
      ))}

      <div role="status" aria-live="polite" className="min-h-6">
        {undo ? (
          <p className="inline-flex flex-wrap items-center gap-3 rounded-md bg-ink px-4 py-2 text-white">
            Line deleted{undo.line.description ? `: ${undo.line.description}` : ""}.
            <button type="button" className="rounded px-2 font-bold text-highlight underline focus-visible:outline-white" onClick={() => dispatch({ type: "undoDelete" })}>
              Undo
            </button>
          </p>
        ) : null}
      </div>

      <div className="flex flex-col-reverse gap-3 border-t border-rule pt-6 sm:flex-row sm:justify-between">
        <button type="button" className="btn btn-secondary" onClick={onBack}>
          Back
        </button>
        <button type="button" className="btn btn-primary text-lg" onClick={onContinue}>
          This looks right, continue
        </button>
      </div>
    </div>
  );
}

function DocumentReview({
  doc,
  dispatch,
  newLineId,
  onAddLine,
}: {
  doc: CaseDocument;
  dispatch: (action: CheckerAction) => void;
  newLineId: string | null;
  onAddLine: () => void;
}) {
  const id = useId();
  const isBill = doc.kind === "itemized_bill" || doc.kind === "summary_bill" || doc.kind === "other";
  return (
    <section aria-labelledby={`${id}-title`} className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h2 id={`${id}-title`} className="truncate text-2xl font-extrabold">
            {doc.name}
          </h2>
          <p className="text-ink-soft">
            {doc.kind === "eob"
              ? `Explanation of Benefits · ${plural(doc.eob?.lines.length ?? 0, "service")}`
              : `${doc.header.provider ? `${doc.header.provider} · ` : ""}${plural(doc.lines.length, "line")}`}
          </p>
        </div>
        <div>
          <label htmlFor={`${id}-kind`} className="block text-sm font-semibold">
            What is this document?
          </label>
          <select
            id={`${id}-kind`}
            className="mt-1 rounded-md border border-rule-strong bg-card px-3 py-2.5"
            value={doc.kind}
            onChange={(e) => dispatch({ type: "setKind", docId: doc.id, kind: e.target.value as DocumentKind })}
          >
            {DOCUMENT_KINDS.map((k) => (
              <option key={k} value={k}>
                {DOCUMENT_KIND_LABELS[k]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {doc.notes.length > 0 ? (
        <ul className="space-y-2">
          {doc.notes.map((note) => (
            <li key={note} className="rounded-md border-l-4 border-primary bg-primary-faint px-4 py-3">
              {note}
            </li>
          ))}
        </ul>
      ) : null}

      {doc.kind === "eob" ? <EobReview doc={doc} dispatch={dispatch} /> : <BillDetails doc={doc} dispatch={dispatch} />}

      {doc.kind !== "eob" && (isBill || doc.lines.length > 0) ? (
        <div>
          <h3 className="text-xl font-bold">Charges and credits</h3>
          {doc.lines.length === 0 ? (
            <p className="mt-2 text-ink-soft">We didn&apos;t find any charge lines. You can add them yourself.</p>
          ) : null}
          <ol className="card mt-3 divide-y divide-rule overflow-hidden" aria-label={`Lines from ${doc.name}`}>
            {doc.lines.map((line, index) => (
              <LineItem
                key={line.id}
                line={line}
                index={index}
                startEditing={line.id === newLineId}
                onChange={(patch) => dispatch({ type: "updateLine", docId: doc.id, lineId: line.id, patch })}
                onDelete={() => dispatch({ type: "deleteLine", docId: doc.id, lineId: line.id })}
              />
            ))}
          </ol>
          <button type="button" className="btn btn-secondary mt-4" onClick={onAddLine}>
            Add a line
          </button>
        </div>
      ) : null}

      {isBill ? <TotalsEditor doc={doc} dispatch={dispatch} /> : null}
    </section>
  );
}

const DATE_FIELDS = [
  ["statementDate", "Statement date"],
  ["admissionDate", "Admission date (hospital stays)"],
  ["dischargeDate", "Discharge date (hospital stays)"],
] as const;

function BillDetails({ doc, dispatch }: { doc: CaseDocument; dispatch: (action: CheckerAction) => void }) {
  const id = useId();
  const h = doc.header;
  return (
    <details className="card group p-4" open={!h.statementDate}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 font-bold [&::-webkit-details-marker]:hidden">
        Bill details
        <span className="text-sm font-normal text-ink-soft group-open:hidden">
          {[h.provider, h.accountNumber ? `Account ${h.accountNumber}` : null].filter(Boolean).join(" · ") || "Add them"}
        </span>
      </summary>
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-provider`} className="font-semibold">
            Hospital or provider
          </label>
          <input
            id={`${id}-provider`}
            className="mt-1 w-full rounded-md border border-rule-strong bg-card px-3 py-2.5"
            value={h.provider ?? ""}
            maxLength={200}
            onChange={(e) => dispatch({ type: "updateHeader", docId: doc.id, patch: { provider: e.target.value || undefined } })}
          />
        </div>
        <div>
          <label htmlFor={`${id}-account`} className="font-semibold">
            Account number
          </label>
          <input
            id={`${id}-account`}
            className="mt-1 w-full rounded-md border border-rule-strong bg-card px-3 py-2.5 font-mono"
            value={h.accountNumber ?? ""}
            maxLength={60}
            autoComplete="off"
            onChange={(e) => dispatch({ type: "updateHeader", docId: doc.id, patch: { accountNumber: e.target.value || undefined } })}
          />
        </div>
        {DATE_FIELDS.map(([key, label]) => (
          <div key={key}>
            <label htmlFor={`${id}-${key}`} className="font-semibold">
              {label}
            </label>
            <input
              id={`${id}-${key}`}
              type="date"
              className="mt-1 w-full rounded-md border border-rule-strong bg-card px-3 py-2.5"
              value={h[key] ?? ""}
              onChange={(e) => dispatch({ type: "updateHeader", docId: doc.id, patch: { [key]: parseDate(e.target.value) ?? undefined } })}
            />
          </div>
        ))}
      </div>
    </details>
  );
}

const TOTAL_FIELDS: { key: keyof Totals; label: string; credit: boolean }[] = [
  { key: "chargesCents", label: "Total charges", credit: false },
  { key: "insurancePaymentsCents", label: "Paid by insurance", credit: true },
  { key: "adjustmentsCents", label: "Adjustments and discounts", credit: true },
  { key: "patientPaymentsCents", label: "Paid by you", credit: true },
  { key: "amountDueCents", label: "Amount due", credit: false },
];

function TotalsEditor({ doc, dispatch }: { doc: CaseDocument; dispatch: (action: CheckerAction) => void }) {
  const id = useId();
  const check = checkTotals(doc);
  return (
    <div className="card p-5">
      <h3 className="text-xl font-bold">Totals on the bill</h3>
      <p className="mt-1 text-sm text-ink-soft">These come from the summary on your bill. Fix them if we read them wrong.</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {TOTAL_FIELDS.map((field) => (
          <TotalField key={field.key} id={`${id}-${field.key}`} doc={doc} field={field} dispatch={dispatch} />
        ))}
      </div>
      <TotalsResult check={check} />
    </div>
  );
}

function TotalField({
  id,
  doc,
  field,
  dispatch,
}: {
  id: string;
  doc: CaseDocument;
  field: (typeof TOTAL_FIELDS)[number];
  dispatch: (action: CheckerAction) => void;
}) {
  const value = doc.header.totals[field.key];
  const [text, setText] = useState(value === undefined ? "" : centsToInput(Math.abs(value)));
  const [error, setError] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="font-semibold">
        {field.label}
      </label>
      <input
        id={id}
        className="mt-1 w-full rounded-md border border-rule-strong bg-card px-3 py-2.5 font-mono"
        inputMode="decimal"
        value={text}
        placeholder="Not shown"
        aria-invalid={error || undefined}
        onChange={(e) => {
          setText(e.target.value);
          if (!e.target.value.trim()) {
            setError(false);
            dispatch({ type: "updateTotals", docId: doc.id, patch: { [field.key]: undefined } });
            return;
          }
          const cents = parseMoney(e.target.value);
          setError(cents === null);
          if (cents !== null) dispatch({ type: "updateTotals", docId: doc.id, patch: { [field.key]: field.credit ? -Math.abs(cents) : cents } });
        }}
      />
      {error ? <p className="mt-1 text-sm font-semibold text-danger">Enter an amount like 1,234.56.</p> : null}
    </div>
  );
}

function TotalsResult({ check }: { check: ReturnType<typeof checkTotals> }) {
  const items: { ok: boolean; text: string }[] = [];
  if (check.chargesMatch !== undefined) {
    items.push(
      check.chargesMatch
        ? { ok: true, text: `The charges add up to the total on the bill (${formatUSD(check.statedChargesCents!)}).` }
        : {
            ok: false,
            text: `The charges listed add up to ${formatUSD(check.lineChargesCents)}, but the bill's total is ${formatUSD(check.statedChargesCents!)}. That's a ${formatUSD(Math.abs(check.chargesDifferenceCents!))} difference.`,
          },
    );
  }
  if (check.dueMatch !== undefined) {
    items.push(
      check.dueMatch
        ? { ok: true, text: "The amount due matches the charges minus payments and adjustments." }
        : {
            ok: false,
            text: `Charges minus payments and adjustments come to ${formatUSD(check.expectedDueCents!)}, but the bill asks for ${formatUSD(check.statedDueCents!)}.`,
          },
    );
  }
  if (items.length === 0) {
    return <p className="mt-5 text-ink-soft">Add the totals from your bill and we&apos;ll check that they add up.</p>;
  }
  return (
    <ul className="mt-5 space-y-2" aria-label="Totals check">
      {items.map((item) => (
        <li key={item.text} className={`flex gap-3 rounded-md px-4 py-3 ${item.ok ? "bg-primary-faint" : "bg-highlight-soft"}`}>
          <span aria-hidden="true" className={`mt-0.5 font-bold ${item.ok ? "text-primary" : "text-money"}`}>
            {item.ok ? "✓" : "!"}
          </span>
          <span>
            <span className="sr-only">{item.ok ? "Adds up: " : "Worth a closer look: "}</span>
            {item.text}
          </span>
        </li>
      ))}
    </ul>
  );
}
