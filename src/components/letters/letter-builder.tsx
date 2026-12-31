"use client";

import { loadPdf } from "@/lib/letters/lazy";
import { useId, useState } from "react";
import { FIELDS, FLAGS, isFlagKey, isListKey, LISTS, type FieldKey } from "@/lib/letters/fields";
import { LETTERS, letterById, MAILING_TIPS } from "@/lib/letters/library";
import { fieldsFor, renderDoc } from "@/lib/letters/render";
import { templateVariables, type TemplateVars } from "@/lib/letters/template";
import { formatLongDate } from "@/lib/dates";
import { Chevron } from "../chevron";

const INPUT = "mt-1 w-full rounded-md border border-rule-strong bg-card px-3 py-2.5";

/** Splits a letter into text and [placeholders], so the preview can mark what's still missing. */
function withMarks(text: string) {
  return text.split(/(\[[^\]\n]{2,60}\])/g).map((part, i) =>
    /^\[[^\]]+\]$/.test(part) ? (
      <mark key={i} className="rounded bg-highlight-soft px-0.5 text-ink">
        {part}
      </mark>
    ) : (
      <span key={i}>{part}</span>
    ),
  );
}

export function LetterBuilder({
  letterId,
  onLetterChange,
  base,
  values,
  onValues,
  onUsed,
}: {
  letterId: string;
  onLetterChange: (id: string) => void;
  /** Values from the checked bill (empty when there's no bill). */
  base: TemplateVars;
  /** What the person typed, shared across letters. */
  values: TemplateVars;
  onValues: (patch: TemplateVars) => void;
  /** Told when the person downloads or copies a letter (for a saved case's timeline). */
  onUsed?: (how: "downloaded" | "copied", title: string) => void;
}) {
  const id = useId();
  const [status, setStatus] = useState("");
  const doc = letterById(letterId) ?? LETTERS[0]!;
  const vars = templateVariables(doc.body);
  const fields = fieldsFor(doc);
  const you = fields.filter((f) => FIELDS[f].source === "you");
  const bill = fields.filter((f) => FIELDS[f].source !== "you");
  const flags = vars.filter(isFlagKey);
  const lists = vars.filter(isListKey).filter((k) => !(Array.isArray(base[k]) && (base[k] as unknown[]).length > 0));
  const merged: TemplateVars = { ...base, ...values };
  for (const key of lists) {
    const typed = values[`${key}Text`];
    merged[key] = typeof typed === "string" ? typed.split("\n").map((t) => t.trim()).filter(Boolean).map((t) => (key === "findings" ? { title: t } : { item: t })) : [];
  }
  const { text, missing } = renderDoc(doc, merged);

  const fieldInput = (key: FieldKey) => {
    const info = FIELDS[key];
    const value = typeof merged[key] === "string" || typeof merged[key] === "number" ? String(merged[key]) : "";
    const common = {
      id: `${id}-${key}`,
      value,
      autoComplete: key === "senderName" ? "name" : key === "senderEmail" ? "email" : key === "senderPhone" ? "tel" : key === "senderAddress" ? "street-address" : "off",
      "aria-describedby": "help" in info && info.help ? `${id}-${key}-help` : undefined,
      className: INPUT,
      onChange: (e: { target: { value: string } }) => onValues({ [key]: e.target.value }),
    };
    return (
      <div key={key}>
        <label htmlFor={`${id}-${key}`} className="font-semibold">
          {info.label}
        </label>
        {"help" in info && info.help ? (
          <p id={`${id}-${key}-help`} className="text-sm text-ink-soft">
            {info.help}
          </p>
        ) : null}
        {"multiline" in info && info.multiline ? <textarea rows={3} {...common} /> : <input {...common} />}
      </div>
    );
  };

  const download = async () => {
    const { letterPdf, downloadBytes } = await loadPdf();
    downloadBytes(await letterPdf(doc.title, text), `${doc.id}.pdf`, "application/pdf");
    setStatus("Downloaded the PDF.");
    onUsed?.("downloaded", doc.title);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("Copied the letter. Paste it into an email or a document.");
      onUsed?.("copied", doc.title);
    } catch {
      setStatus("Your browser didn't let us copy. Select the letter text and copy it yourself.");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <label htmlFor={`${id}-letter`} className="block text-lg font-bold">
          Letter
        </label>
        <select id={`${id}-letter`} className={`${INPUT} sm:max-w-xl`} value={doc.id} onChange={(e) => onLetterChange(e.target.value)}>
          {LETTERS.map((l) => (
            <option key={l.id} value={l.id}>
              {l.title}
            </option>
          ))}
        </select>
        <p className="mt-2 text-ink-soft">{doc.summary}</p>
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className="space-y-6">
          {you.length > 0 ? (
            <fieldset className="space-y-4">
              <legend className="text-lg font-bold">About you</legend>
              <p className="text-sm text-ink-soft">Type these yourself. We never copy your name or address from the bill, and nothing you type leaves this device.</p>
              {you.map(fieldInput)}
            </fieldset>
          ) : null}
          {bill.length > 0 ? (
            <fieldset className="space-y-4">
              <legend className="text-lg font-bold">About the bill</legend>
              {Object.keys(base).length > 0 ? <p className="text-sm text-ink-soft">Filled in from your bill. Fix anything that&apos;s wrong.</p> : null}
              {bill.map(fieldInput)}
            </fieldset>
          ) : null}
          {flags.length > 0 ? (
            <fieldset className="space-y-2">
              <legend className="text-lg font-bold">What applies to you</legend>
              {flags.map((flag) => (
                <label key={flag} className="flex min-h-11 cursor-pointer items-start gap-3 py-1">
                  <input type="checkbox" className="mt-1 size-5 shrink-0 accent-primary" checked={Boolean(merged[flag])} onChange={(e) => onValues({ [flag]: e.target.checked })} />
                  <span>{FLAGS[flag]}</span>
                </label>
              ))}
            </fieldset>
          ) : null}
          {lists.map((key) => (
            <div key={key}>
              <label htmlFor={`${id}-${key}`} className="font-semibold">
                {LISTS[key].label}
              </label>
              <p id={`${id}-${key}-help`} className="text-sm text-ink-soft">
                {LISTS[key].help}
              </p>
              <textarea
                id={`${id}-${key}`}
                rows={4}
                aria-describedby={`${id}-${key}-help`}
                className={INPUT}
                value={typeof values[`${key}Text`] === "string" ? (values[`${key}Text`] as string) : ""}
                onChange={(e) => onValues({ [`${key}Text`]: e.target.value })}
              />
            </div>
          ))}
        </div>

        <div className="space-y-4">
          <h3 id={`${id}-preview`} className="text-lg font-bold">
            Your letter
          </h3>
          <div role="region" aria-labelledby={`${id}-preview`} className="card max-h-[70vh] overflow-auto p-5" tabIndex={0}>
            <p className="whitespace-pre-wrap break-words text-base leading-relaxed">{withMarks(text)}</p>
          </div>
          {missing.length > 0 ? (
            <p className="text-sm">
              <span className="font-semibold">Still to fill in:</span> {missing.length} {missing.length === 1 ? "item" : "items"}, marked in the letter.
            </p>
          ) : (
            <p className="text-sm font-semibold text-primary-strong">Everything is filled in.</p>
          )}
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn btn-primary" onClick={download}>
              Download the PDF
            </button>
            <button type="button" className="btn btn-secondary" onClick={copy}>
              Copy the text
            </button>
          </div>
          <p role="status" aria-live="polite" className="min-h-6 text-sm">
            {status}
          </p>
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <section aria-labelledby={`${id}-tips`} className="rounded-lg bg-primary-faint p-5">
          <h3 id={`${id}-tips`} className="font-bold">
            Before you send it
          </h3>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 marker:text-primary">
            {MAILING_TIPS.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
        </section>
        <details className="group card p-5">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 font-bold [&::-webkit-details-marker]:hidden">
            Why this letter works
            <Chevron />
          </summary>
          <p className="mt-2">{doc.basis}</p>
          <ul className="mt-3 space-y-1 text-sm">
            {doc.sources.map((s) => (
              <li key={s.url}>
                <a href={s.url} target="_blank" rel="noreferrer">
                  {s.title}
                </a>{" "}
                <span className="text-ink-soft">(checked {formatLongDate(s.checked)})</span>
              </li>
            ))}
          </ul>
        </details>
      </div>
    </div>
  );
}
