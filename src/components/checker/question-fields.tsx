"use client";

import { useId, useState } from "react";
import { parseDate } from "@/lib/dates";
import { parseMoney } from "@/lib/money";
import type { YesNo } from "@/lib/rules/types";
import { centsToInput } from "./format";

export type Option<T extends string> = { value: T; label: string };

export const YES_NO: Option<YesNo>[] = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
  { value: "not_sure", label: "Not sure" },
];

const INPUT = "mt-2 rounded-md border border-rule-strong bg-card px-3 py-2.5";

/** A question with a few answers, shown as large tap targets. */
export function ChoiceQuestion<T extends string>({
  question,
  why,
  options,
  value,
  onChange,
}: {
  question: string;
  why: string;
  options: Option<T>[];
  value: T | undefined;
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <fieldset aria-describedby={`${id}-why`}>
      <legend className="text-lg font-bold">{question}</legend>
      <p id={`${id}-why`} className="mt-1 text-ink-soft">
        {why}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-rule-strong bg-card px-3 py-2 has-checked:border-primary has-checked:bg-primary-faint has-checked:font-semibold"
          >
            <input type="radio" name={id} value={option.value} checked={value === option.value} onChange={() => onChange(option.value)} className="size-5 shrink-0 accent-primary" />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Label({ id, label, why }: { id: string; label: string; why: string }) {
  return (
    <>
      <label htmlFor={id} className="block text-lg font-bold">
        {label}
      </label>
      <p id={`${id}-why`} className="mt-1 text-ink-soft">
        {why}
      </p>
    </>
  );
}

/** A dollar amount, stored in cents. Clearing the box clears the answer. */
export function MoneyQuestion({ label, why, value, onChange }: { label: string; why: string; value: number | undefined; onChange: (cents: number | undefined) => void }) {
  const id = useId();
  const [text, setText] = useState(value === undefined ? "" : centsToInput(value));
  const [error, setError] = useState(false);
  return (
    <div>
      <Label id={id} label={label} why={why} />
      <div className="flex items-center gap-2">
        <span aria-hidden="true" className="mt-2 font-mono text-lg">
          $
        </span>
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          aria-describedby={`${id}-why${error ? ` ${id}-error` : ""}`}
          aria-invalid={error || undefined}
          className={`${INPUT} w-44 font-mono`}
          value={text}
          onChange={(e) => {
            const next = e.target.value;
            setText(next);
            if (!next.trim()) {
              setError(false);
              onChange(undefined);
              return;
            }
            const cents = parseMoney(next);
            const ok = cents !== null && cents >= 0;
            setError(!ok);
            if (ok) onChange(cents);
          }}
        />
      </div>
      {error ? (
        <p id={`${id}-error`} className="mt-1 text-sm font-semibold text-danger">
          Enter an amount like 1,234.56.
        </p>
      ) : null}
    </div>
  );
}

export function DateQuestion({ label, why, value, onChange }: { label: string; why: string; value: string | undefined; onChange: (date: string | undefined) => void }) {
  const id = useId();
  return (
    <div>
      <Label id={id} label={label} why={why} />
      <input id={id} type="date" aria-describedby={`${id}-why`} className={INPUT} value={value ?? ""} onChange={(e) => onChange(parseDate(e.target.value) ?? undefined)} />
    </div>
  );
}

/**
 * A whole number, typed as text with a number keypad. (A type="number" field loses what was typed
 * before the page's scripts load in Safari, and is harder to use with assistive technology.)
 */
export function NumberQuestion({
  label,
  why,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  why: string;
  value: number | undefined;
  min: number;
  max: number;
  onChange: (value: number | undefined) => void;
}) {
  const id = useId();
  const [text, setText] = useState(value === undefined ? "" : String(value));
  const [error, setError] = useState(false);
  return (
    <div>
      <Label id={id} label={label} why={why} />
      <input
        id={id}
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        aria-describedby={`${id}-why${error ? ` ${id}-error` : ""}`}
        aria-invalid={error || undefined}
        className={`${INPUT} w-28`}
        value={text}
        onChange={(e) => {
          const next = e.target.value;
          setText(next);
          const trimmed = next.trim();
          const n = Number(trimmed);
          const ok = /^\d+$/.test(trimmed) && n >= min && n <= max;
          setError(trimmed !== "" && !ok);
          onChange(ok ? n : undefined);
        }}
      />
      {error ? (
        <p id={`${id}-error`} className="mt-1 text-sm font-semibold text-danger">
          Enter a whole number from {min} to {max}.
        </p>
      ) : null}
    </div>
  );
}

export function ZipQuestion({ label, why, value, note, onChange }: { label: string; why: string; value: string | undefined; note?: string; onChange: (zip: string | undefined) => void }) {
  const id = useId();
  return (
    <div>
      <Label id={id} label={label} why={why} />
      <input
        id={id}
        inputMode="numeric"
        autoComplete="postal-code"
        maxLength={5}
        aria-describedby={`${id}-why${note ? ` ${id}-note` : ""}`}
        className={`${INPUT} w-32 font-mono`}
        value={value ?? ""}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, "").slice(0, 5);
          onChange(digits || undefined);
        }}
      />
      {note ? (
        <p id={`${id}-note`} className="mt-1" role="status">
          {note}
        </p>
      ) : null}
    </div>
  );
}
