"use client";

import { useEffect, useId, useRef, useState } from "react";
import { loadStateRights } from "@/lib/data/loader";
import { todayLocal, formatLongDate } from "@/lib/dates";
import { letterById, SCRIPTS, scriptById } from "@/lib/letters/library";
import { renderDoc } from "@/lib/letters/render";
import type { TemplateVars } from "@/lib/letters/template";
import type { RuleData } from "@/lib/rules/types";
import { STATE_NAMES } from "@/lib/states/names";
import { Chevron } from "@/components/chevron";
import { LetterBuilder } from "./letter-builder";
import { WhereToComplain } from "./where-to-complain";

/** The letter builder without a bill: everything is typed in. Reads ?template= or ?script= to start somewhere. */
export function StandaloneLetters() {
  const id = useId();
  const [letterId, setLetterId] = useState("itemized-bill");
  const [openScript, setOpenScript] = useState<string | undefined>(undefined);
  const [values, setValues] = useState<TemplateVars>({});
  const [stateCode, setStateCode] = useState("");
  const [stateRights, setStateRights] = useState<{ code: string; rights: RuleData["state"] } | null>(null);
  const started = useRef(false);
  // Today's date is set in the browser after the first paint; the page itself is prerendered.
  const [today, setToday] = useState<string | undefined>(undefined);
  const base: TemplateVars = today ? { today } : {};

  // Read the query string after the first paint, so the page itself stays static.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (started.current) return;
      started.current = true;
      setToday(formatLongDate(todayLocal()));
      const params = new URLSearchParams(window.location.search);
      const template = params.get("template");
      const script = params.get("script");
      if (letterById(template)) setLetterId(template!);
      if (scriptById(script)) {
        setOpenScript(script!);
        document.getElementById(`${id}-script-${script}`)?.scrollIntoView({ block: "start" });
      } else if (template) document.getElementById(`${id}-write`)?.scrollIntoView({ block: "start" });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [id]);

  useEffect(() => {
    if (!stateCode) return;
    let cancelled = false;
    loadStateRights(stateCode)
      .then((data) => {
        if (!cancelled) setStateRights({ code: stateCode, rights: { code: stateCode, data } });
      })
      .catch(() => {
        if (!cancelled) setStateRights({ code: stateCode, rights: { code: stateCode, data: null } });
      });
    return () => {
      cancelled = true;
    };
  }, [stateCode]);

  return (
    <div className="space-y-14">
      <section aria-labelledby={`${id}-write`}>
        <h2 id={`${id}-write`} className="scroll-mt-6 text-2xl font-extrabold">
          Write a letter
        </h2>
        <p className="mt-2 max-w-3xl text-ink-soft">
          Pick a letter and fill in the blanks. If you{" "}
          <a href="/check">check your bill first</a>, we fill in the bill&apos;s details and list what we found for you.
        </p>
        <div className="mt-5">
          <LetterBuilder letterId={letterId} onLetterChange={setLetterId} base={base} values={values} onValues={(patch) => setValues((v) => ({ ...v, ...patch }))} />
        </div>
      </section>

      <section aria-labelledby={`${id}-scripts`}>
        <h2 id={`${id}-scripts`} className="text-2xl font-extrabold">
          What to say on the phone
        </h2>
        <div className="mt-4 space-y-3">
          {SCRIPTS.map((script) => (
            <details
              key={script.id}
              id={`${id}-script-${script.id}`}
              open={openScript === script.id}
              onToggle={(e) => {
                if ((e.currentTarget as HTMLDetailsElement).open && openScript !== script.id) setOpenScript(script.id);
              }}
              className="group card scroll-mt-6 p-5"
            >
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
                <span>
                  <span className="block text-lg font-bold">{script.title}</span>
                  <span className="block text-ink-soft">{script.summary}</span>
                </span>
                <Chevron />
              </summary>
              <p className="mt-3 whitespace-pre-wrap leading-relaxed">{renderDoc(script, { ...base, ...values }).text}</p>
            </details>
          ))}
        </div>
      </section>

      <section aria-labelledby={`${id}-complain`}>
        <h2 id={`${id}-complain`} className="text-2xl font-extrabold">
          Where to complain
        </h2>
        <p className="mt-2 max-w-3xl text-ink-soft">If the billing office won&apos;t fix a problem, these offices can help. Filing is free.</p>
        <label htmlFor={`${id}-state`} className="mt-4 block font-semibold">
          Your state
        </label>
        <select id={`${id}-state`} className="mt-1 rounded-md border border-rule-strong bg-card px-3 py-2.5" value={stateCode} onChange={(e) => setStateCode(e.target.value)}>
          <option value="">Choose your state</option>
          {Object.entries(STATE_NAMES).map(([code, name]) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </select>
        <div className="mt-4">
          <WhereToComplain state={stateRights && stateRights.code === stateCode ? stateRights.rights : undefined} />
        </div>
      </section>
    </div>
  );
}
