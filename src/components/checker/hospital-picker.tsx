"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { loadHospitalList } from "@/lib/data/loader";
import { sameProvider } from "@/lib/rules/case";
import type { Hospital, HospitalOwnership } from "@/lib/rules/types";

const OWNERSHIP_LABELS: Record<HospitalOwnership, string> = {
  np: "Nonprofit",
  gov: "Government",
  fed: "Federal (VA or military)",
  prop: "For-profit",
  phys: "Owned by doctors",
  tribal: "Tribal",
  other: "Other",
};

const SHOWN = 6;

export function HospitalPicker({
  state,
  stateName,
  providerName,
  value,
  onChange,
}: {
  state: string | undefined;
  stateName: string | undefined;
  providerName: string | undefined;
  value: { ccn: string; state: string } | undefined;
  onChange: (value: { ccn: string; state: string } | undefined) => void;
}) {
  const id = useId();
  const [lists, setLists] = useState<Record<string, Hospital[] | "error">>({});
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!state || lists[state]) return;
    let cancelled = false;
    loadHospitalList(state)
      .then((list) => {
        if (!cancelled) setLists((all) => ({ ...all, [state]: list }));
      })
      .catch(() => {
        if (!cancelled) setLists((all) => ({ ...all, [state]: "error" }));
      });
    return () => {
      cancelled = true;
    };
  }, [state, lists]);

  const list = state ? lists[state] : undefined;
  const matches = useMemo(() => {
    if (!Array.isArray(list)) return [];
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const found = list.filter((h) => words.every((w) => `${h.name} ${h.city}`.toLowerCase().includes(w)));
    const likely = (h: Hospital) => (sameProvider(providerName, h.name) ? 0 : 1);
    const selected = (h: Hospital) => (h.ccn === value?.ccn ? -1 : 0);
    return [...found].sort((a, b) => selected(a) - selected(b) || likely(a) - likely(b) || a.name.localeCompare(b.name)).slice(0, SHOWN);
  }, [list, query, providerName, value]);

  return (
    <fieldset aria-describedby={`${id}-why`}>
      <legend className="text-lg font-bold">Which hospital sent this bill?</legend>
      <p id={`${id}-why`} className="mt-1 text-ink-soft">
        Nonprofit hospitals must offer financial help. Medicare&apos;s hospital list tells us whether this one is nonprofit.
      </p>
      {!state ? (
        <p className="mt-3">Enter your ZIP code above, and we&apos;ll list the hospitals in your state.</p>
      ) : list === "error" ? (
        <p className="mt-3">We couldn&apos;t load the hospital list. You can skip this question.</p>
      ) : !list ? (
        <p className="mt-3" role="status">
          Loading hospitals in {stateName ?? state}…
        </p>
      ) : (
        <>
          <label htmlFor={`${id}-search`} className="mt-3 block font-semibold">
            Search hospitals in {stateName ?? state} by name or city
          </label>
          <input
            id={`${id}-search`}
            type="search"
            autoComplete="off"
            className="mt-1 w-full max-w-md rounded-md border border-rule-strong bg-card px-3 py-2.5"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <p className="sr-only" role="status">
            {matches.length === 0 ? "No hospitals match." : `${matches.length} hospitals shown.`}
          </p>
          {matches.length === 0 ? (
            <p className="mt-3">No hospitals match. Try fewer words.</p>
          ) : (
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {matches.map((h) => (
                <label
                  key={h.ccn}
                  className="flex min-h-11 cursor-pointer items-start gap-2 rounded-md border border-rule-strong bg-card px-3 py-2 has-checked:border-primary has-checked:bg-primary-faint"
                >
                  <input
                    type="radio"
                    name={`${id}-hospital`}
                    className="mt-1 size-5 shrink-0 accent-primary"
                    checked={value?.ccn === h.ccn}
                    onChange={() => onChange({ ccn: h.ccn, state: h.state })}
                  />
                  <span>
                    <span className="block font-semibold">{h.name}</span>
                    <span className="block text-sm text-ink-soft">
                      {h.city} · {OWNERSHIP_LABELS[h.ownership]}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          )}
          {value ? (
            <button type="button" className="mt-3 text-primary underline" onClick={() => onChange(undefined)}>
              Clear my choice
            </button>
          ) : null}
        </>
      )}
    </fieldset>
  );
}
