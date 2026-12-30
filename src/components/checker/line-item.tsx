"use client";

import { describeCode, revenueCategory } from "@/lib/codes/describe";
import { useEffect, useId, useRef, useState } from "react";
import { uncertainFields } from "@/lib/checker/state";
import { parseDate } from "@/lib/dates";
import type { BillLine, LineKind } from "@/lib/model";
import { LINE_KINDS } from "@/lib/model/constants";
import { parseMoney } from "@/lib/money";
import { normalizeRevenueCode, parseCode } from "@/lib/reader/tokens";
import { centsToInput, listFields, showDate, showMoney } from "./format";

const ACTION =
  "inline-flex min-h-11 items-center rounded-md px-2 text-[0.95rem] font-semibold text-primary underline decoration-1 underline-offset-4 hover:bg-primary-faint hover:text-primary-strong";

const KIND_LABELS: Record<LineKind, string> = { charge: "Charge", payment: "Payment", adjustment: "Adjustment or discount" };

/** In plain words, what the code is and which department charged it (our own descriptions, never AMA text). */
function Explanation({ line }: { line: BillLine }) {
  if (line.kind !== "charge") return null;
  const what = line.code ? describeCode(line.code) : null;
  const department = line.revenueCode ? revenueCategory(line.revenueCode) : null;
  if (!what && !department) return null;
  return (
    <div className="mt-1.5 space-y-0.5 text-sm text-ink-soft">
      {what ? (
        <p>
          <span className="font-semibold">What this is:</span> {what}
          {line.code ? (
            <>
              {". "}
              <a href={`/tools/codes?code=${encodeURIComponent(line.code)}`} target="_blank" rel="noopener" className="whitespace-nowrap">
                Medicare price<span className="sr-only"> for {line.code} (opens in a new tab)</span>
              </a>
            </>
          ) : null}
        </p>
      ) : null}
      {department ? (
        <p>
          <span className="font-semibold">Department:</span> {department}
        </p>
      ) : null}
    </div>
  );
}

export function LineItem({
  line,
  index,
  startEditing,
  onChange,
  onDelete,
}: {
  line: BillLine;
  index: number;
  startEditing?: boolean;
  onChange: (patch: Partial<BillLine>) => void;
  onDelete: () => void;
}) {
  // New blank lines (added by the person) open ready to type in.
  const blank = Boolean(line.flags.added) && !line.description && !line.code && line.amountCents === 0;
  const [editing, setEditing] = useState(Boolean(startEditing) || blank);
  const editButton = useRef<HTMLButtonElement>(null);
  const uncertain = uncertainFields(line);
  const credit = line.kind !== "charge";
  const label = line.description || line.code || `Line ${index + 1}`;

  return (
    <li className={`px-4 py-3 sm:px-5 ${line.flags.notRecognized ? "bg-highlight-soft" : ""}`}>
      {editing ? (
        <LineEditor
          line={line}
          onChange={onChange}
          onDone={() => {
            setEditing(false);
            requestAnimationFrame(() => editButton.current?.focus());
          }}
        />
      ) : (
        <>
          <div className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1">
            <p className="text-sm text-ink-soft">
              {showDate(line.date)}
              {line.code ? <span className="font-mono"> · {line.code}</span> : null}
              {line.modifiers.length ? <span className="font-mono">-{line.modifiers.join("-")}</span> : null}
              {line.revenueCode ? <span> · Rev {line.revenueCode}</span> : null}
            </p>
            <p className={`row-span-2 self-center text-right font-mono text-lg font-semibold tabular ${credit ? "text-ink-soft" : ""}`}>
              {showMoney(line.amountCents)}
            </p>
            <p className="font-semibold">
              {line.description || <span className="text-ink-soft italic">No description</span>}
              {line.units !== 1 ? <span className="font-normal text-ink-soft"> · {line.units} units</span> : null}
              {credit ? <span className="font-normal text-ink-soft"> · {KIND_LABELS[line.kind]}</span> : null}
            </p>
          </div>
          <Explanation line={line} />
          {uncertain.length > 0 ? (
            <p className="mt-2 inline-flex items-center gap-2 rounded-md bg-highlight-soft px-2.5 py-1 text-sm">
              <svg aria-hidden="true" viewBox="0 0 20 20" className="size-4 text-money">
                <circle cx="10" cy="10" r="9" fill="currentColor" opacity="0.18" />
                <path d="M10 5.5v5.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                <circle cx="10" cy="14.3" r="1.2" fill="currentColor" />
              </svg>
              Check this: we weren&apos;t sure about the {listFields(uncertain)}.
            </p>
          ) : null}
          {line.flags.notRecognized ? <p className="mt-2 text-sm font-semibold">You marked this as a charge you don&apos;t recognize.</p> : null}
          <div className="mt-1 -ml-2 flex flex-wrap items-center">
            <button ref={editButton} type="button" className={ACTION} onClick={() => setEditing(true)}>
              Edit<span className="sr-only"> {label}</span>
            </button>
            <button
              type="button"
              aria-pressed={Boolean(line.flags.notRecognized)}
              className={ACTION}
              onClick={() => onChange({ flags: { ...line.flags, notRecognized: !line.flags.notRecognized } })}
            >
              {line.flags.notRecognized ? "I recognize this after all" : "I don't recognize this"}
              <span className="sr-only"> ({label})</span>
            </button>
            <button type="button" className={ACTION} onClick={onDelete}>
              Delete<span className="sr-only"> {label}</span>
            </button>
          </div>
        </>
      )}
    </li>
  );
}

function LineEditor({ line, onChange, onDone }: { line: BillLine; onChange: (patch: Partial<BillLine>) => void; onDone: () => void }) {
  const id = useId();
  const first = useRef<HTMLInputElement>(null);
  const uncertain = new Set(uncertainFields(line));
  const [amountText, setAmountText] = useState(centsToInput(line.amountCents));
  const [codeText, setCodeText] = useState([line.code, ...line.modifiers].filter(Boolean).join(" "));
  const [revText, setRevText] = useState(line.revenueCode ?? "");
  const [unitsText, setUnitsText] = useState(String(line.units));
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    first.current?.focus();
  }, []);

  const flag = (field: Parameters<typeof uncertain.has>[0]) =>
    uncertain.has(field) ? <span className="ml-2 rounded bg-highlight px-1.5 text-xs font-bold">Check this</span> : null;
  const inputClass = (field: Parameters<typeof uncertain.has>[0]) =>
    `mt-1 w-full rounded-md border bg-card px-3 py-2.5 text-base ${uncertain.has(field) ? "border-money border-2" : "border-rule-strong"}`;

  const setError = (key: string, message: string | null) =>
    setErrors((prev) => {
      const next = { ...prev };
      if (message) next[key] = message;
      else delete next[key];
      return next;
    });

  return (
    <fieldset>
      <legend className="text-lg font-bold">Edit this line</legend>
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-date`} className="font-semibold">
            Date of service{flag("date")}
          </label>
          <input
            ref={first}
            id={`${id}-date`}
            type="date"
            className={inputClass("date")}
            value={line.date ?? ""}
            onChange={(e) => onChange({ date: parseDate(e.target.value) ?? undefined })}
          />
        </div>
        <div>
          <label htmlFor={`${id}-kind`} className="font-semibold">
            Type
          </label>
          <select
            id={`${id}-kind`}
            className="mt-1 w-full rounded-md border border-rule-strong bg-card px-3 py-2.5 text-base"
            value={line.kind}
            onChange={(e) => {
              const kind = e.target.value as LineKind;
              onChange({ kind, amountCents: kind === "charge" ? Math.abs(line.amountCents) : -Math.abs(line.amountCents) });
              setAmountText(centsToInput(kind === "charge" ? Math.abs(line.amountCents) : -Math.abs(line.amountCents)));
            }}
          >
            {LINE_KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_LABELS[k]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${id}-code`} className="font-semibold">
            Code and modifiers{flag("code")}
          </label>
          <input
            id={`${id}-code`}
            className={`${inputClass("code")} font-mono`}
            value={codeText}
            aria-describedby={`${id}-code-hint ${errors.code ? `${id}-code-error` : ""}`}
            autoComplete="off"
            onChange={(e) => {
              setCodeText(e.target.value);
              const text = e.target.value.trim();
              if (!text) {
                setError("code", null);
                onChange({ code: undefined, codeType: undefined, modifiers: [] });
                return;
              }
              const parsed = parseCode(text);
              if (parsed) {
                setError("code", null);
                onChange({ code: parsed.code, codeType: parsed.codeType, modifiers: parsed.modifiers });
              } else {
                setError("code", "Enter a 5-character code like 85025 or J1885, then any modifiers, like 99284 25.");
              }
            }}
          />
          <p id={`${id}-code-hint`} className="mt-1 text-sm text-ink-soft">
            Usually 5 characters, like 85025 or J1885.
          </p>
          {errors.code ? (
            <p id={`${id}-code-error`} className="mt-1 text-sm font-semibold text-danger">
              {errors.code}
            </p>
          ) : null}
        </div>
        <div>
          <label htmlFor={`${id}-rev`} className="font-semibold">
            Revenue code{flag("revenueCode")}
          </label>
          <input
            id={`${id}-rev`}
            className={`${inputClass("revenueCode")} font-mono`}
            inputMode="numeric"
            value={revText}
            aria-describedby={`${id}-rev-hint`}
            autoComplete="off"
            onChange={(e) => {
              setRevText(e.target.value);
              const text = e.target.value.trim();
              if (!text) {
                setError("rev", null);
                onChange({ revenueCode: undefined });
                return;
              }
              const rev = normalizeRevenueCode(text);
              setError("rev", rev ? null : "Revenue codes have 3 or 4 digits, like 0450.");
              if (rev) onChange({ revenueCode: rev });
            }}
          />
          <p id={`${id}-rev-hint`} className="mt-1 text-sm text-ink-soft">
            Hospital bills often show a 4-digit code, like 0450. Leave it empty if there isn&apos;t one.
          </p>
          {errors.rev ? <p className="mt-1 text-sm font-semibold text-danger">{errors.rev}</p> : null}
        </div>
        <div className="sm:col-span-2">
          <label htmlFor={`${id}-desc`} className="font-semibold">
            Description, as printed on the bill{flag("description")}
          </label>
          <input
            id={`${id}-desc`}
            className={inputClass("description")}
            value={line.description}
            maxLength={400}
            onChange={(e) => onChange({ description: e.target.value })}
          />
        </div>
        <div>
          <label htmlFor={`${id}-units`} className="font-semibold">
            Quantity{flag("units")}
          </label>
          <input
            id={`${id}-units`}
            className={inputClass("units")}
            inputMode="decimal"
            value={unitsText}
            onChange={(e) => {
              setUnitsText(e.target.value);
              const value = Number(e.target.value);
              const ok = e.target.value.trim() !== "" && Number.isFinite(value) && value > 0 && value <= 100000;
              setError("units", ok ? null : "Enter a number greater than 0.");
              if (ok) onChange({ units: value });
            }}
          />
          {errors.units ? <p className="mt-1 text-sm font-semibold text-danger">{errors.units}</p> : null}
        </div>
        <div>
          <label htmlFor={`${id}-amount`} className="font-semibold">
            Amount in dollars{flag("amount")}
          </label>
          <input
            id={`${id}-amount`}
            className={`${inputClass("amount")} font-mono`}
            inputMode="decimal"
            value={amountText}
            aria-describedby={errors.amount ? `${id}-amount-error` : undefined}
            onChange={(e) => {
              setAmountText(e.target.value);
              const cents = parseMoney(e.target.value);
              setError("amount", cents === null ? "Enter an amount like 186.00." : null);
              if (cents !== null) onChange({ amountCents: line.kind === "charge" ? cents : -Math.abs(cents) });
            }}
          />
          {errors.amount ? (
            <p id={`${id}-amount-error`} className="mt-1 text-sm font-semibold text-danger">
              {errors.amount}
            </p>
          ) : null}
        </div>
      </div>
      <button type="button" className="btn btn-primary mt-5" onClick={onDone}>
        Done
      </button>
    </fieldset>
  );
}
