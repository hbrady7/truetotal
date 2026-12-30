"use client";

import { useEffect, useState } from "react";
import type { Hospital, PovertyGuidelines } from "@/lib/rules/types";
import { STATE_NAMES } from "@/lib/states/names";
import type { StateData } from "@/lib/states/schema";
import { type FinancialAnswers, screenFinancialHelp } from "@/lib/tools/screeners";
import { HospitalPicker } from "../checker/hospital-picker";
import { MoneyQuestion, NumberQuestion, ZipQuestion } from "../checker/question-fields";
import { ResultCard } from "./result-card";

const loader = () => import("@/lib/data/loader");

export function FinancialHelpTool() {
  const [a, setA] = useState<FinancialAnswers>({});
  const [zip, setZip] = useState<string | undefined>();
  const [poverty, setPoverty] = useState<PovertyGuidelines | null>(null);
  const [state, setState] = useState<StateData | null>(null);
  const [picked, setPicked] = useState<{ ccn: string; state: string } | undefined>();
  const [hospital, setHospital] = useState<Hospital | null>(null);
  const set = (patch: Partial<FinancialAnswers>) => setA((prev) => ({ ...prev, ...patch }));

  useEffect(() => {
    let live = true;
    void loader()
      .then(({ loadPoverty }) => loadPoverty())
      .then((p) => live && setPoverty(p));
    return () => {
      live = false;
    };
  }, []);

  // ZIP code to state (for the state's charity care law and the hospital list). Only the file for that ZIP is fetched.
  useEffect(() => {
    if (!zip) return;
    let live = true;
    void loader()
      .then(async ({ stateForZip, loadStateRights }) => {
        const code = await stateForZip(zip);
        return { code, data: code ? await loadStateRights(code) : null };
      })
      .then(({ code, data }) => {
        if (!live) return;
        setA((prev) => ({ ...prev, state: code }));
        setState(data);
      });
    return () => {
      live = false;
    };
  }, [zip]);

  useEffect(() => {
    if (!picked) return;
    let live = true;
    void loader()
      .then(({ loadHospitalList }) => loadHospitalList(picked.state))
      .then((list) => live && setHospital(list.find((h) => h.ccn === picked.ccn) ?? null));
    return () => {
      live = false;
    };
  }, [picked]);

  const stateCode = zip ? a.state : undefined;
  const result = screenFinancialHelp(a, poverty, stateCode ? state : null, picked ? hospital : null);
  const law = result.stateLaw;

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_1fr]">
      <div className="space-y-8">
        <NumberQuestion label="How many people are in your household?" why="You, plus anyone you claim on your taxes or support." value={a.householdSize} min={1} max={20} onChange={(householdSize) => set({ householdSize })} />
        <MoneyQuestion label="What's your household's yearly income before taxes?" why="Hospitals compare it with the federal poverty guidelines. It stays on this device." value={a.annualIncomeCents} onChange={(annualIncomeCents) => set({ annualIncomeCents })} />
        <ZipQuestion
          label="Your ZIP code"
          why="To find your state's rules and its hospitals. Alaska and Hawaii use higher guidelines."
          value={zip}
          note={stateCode ? `That's in ${STATE_NAMES[stateCode as keyof typeof STATE_NAMES]}.` : undefined}
          onChange={setZip}
        />
        {stateCode ? (
          <HospitalPicker state={stateCode} stateName={STATE_NAMES[stateCode as keyof typeof STATE_NAMES]} providerName={undefined} value={picked} onChange={setPicked} />
        ) : null}
      </div>
      <div className="lg:sticky lg:top-6 lg:self-start">
        <ResultCard
          headline={result.percent !== undefined ? "You may be able to get help with a hospital bill" : "Hospitals can help people who can't afford their bills"}
          points={result.points}
          sources={[...result.sources, ...(law?.citations ?? [])]}
          steps={result.steps}
        >
          {law && state ? (
            <div className="mt-4 rounded-md border-l-4 border-primary bg-primary-faint px-4 py-3">
              <p className="font-bold">{state.name} law</p>
              <p className="mt-1">{law.summary}</p>
              {law.withinFree ? <p className="mt-2 font-semibold">Your income is within the level for free care under this law.</p> : law.withinDiscount ? <p className="mt-2 font-semibold">Your income is within the level for discounted care under this law.</p> : null}
              {law.appliesTo ? <p className="mt-1 text-sm text-ink-soft">Applies to: {law.appliesTo}</p> : null}
            </div>
          ) : null}
        </ResultCard>
      </div>
    </div>
  );
}
