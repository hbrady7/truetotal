"use client";

import { useEffect, useState } from "react";
import type { StateData } from "@/lib/states/schema";
import { STATE_NAMES } from "@/lib/states/names";
import { type SurpriseAnswers, screenSurpriseBill } from "@/lib/tools/screeners";
import { ChoiceQuestion, YES_NO } from "../checker/question-fields";
import { ResultCard } from "./result-card";

export function SurpriseBillTool() {
  const [a, setA] = useState<SurpriseAnswers>({});
  const [stateCode, setStateCode] = useState("");
  const [state, setState] = useState<StateData | null>(null);
  const set = (patch: Partial<SurpriseAnswers>) => setA((prev) => ({ ...prev, ...patch }));

  // State rights load only for ground ambulance rides, where state law matters.
  useEffect(() => {
    if (!stateCode || a.situation !== "ground_ambulance") return;
    let live = true;
    void import("@/lib/data/loader").then(({ loadStateRights }) => loadStateRights(stateCode)).then((d) => live && setState(d));
    return () => {
      live = false;
    };
  }, [stateCode, a.situation]);

  const result = screenSurpriseBill(a, stateCode && state?.state === stateCode ? state : null);

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_1fr]">
      <div className="space-y-8">
        <ChoiceQuestion
          question="What coverage did you have for this care?"
          why="The federal surprise billing law protects most plans from a job or bought yourself. Government programs have their own protections."
          options={[
            { value: "job_or_marketplace", label: "Plan from a job or bought myself" },
            { value: "government", label: "Medicare, Medicaid, TRICARE, VA or IHS" },
            { value: "none", label: "No insurance" },
            { value: "not_sure", label: "Not sure" },
          ]}
          value={a.coverage}
          onChange={(coverage) => set({ coverage })}
        />
        <ChoiceQuestion
          question="What was the care?"
          why="The law covers some situations and not others."
          options={[
            { value: "emergency", label: "Emergency care" },
            { value: "in_network_facility", label: "Planned care at an in-network hospital or surgery center" },
            { value: "air_ambulance", label: "Air ambulance" },
            { value: "ground_ambulance", label: "Ground ambulance" },
            { value: "other", label: "Something else" },
          ]}
          value={a.situation}
          onChange={(situation) => set({ situation })}
        />
        {a.situation === "in_network_facility" ? (
          <>
            <ChoiceQuestion
              question="Was the bill from anesthesia, radiology, a lab, an emergency doctor, a hospitalist, an assistant surgeon, or a newborn or intensive care doctor?"
              why="These providers can never ask you to give up the protection."
              options={YES_NO}
              value={a.ancillary}
              onChange={(ancillary) => set({ ancillary })}
            />
            <ChoiceQuestion
              question="Before your care, did you sign a form agreeing to see an out-of-network provider?"
              why="Some providers can ask you to give up the protection with a proper notice and consent form."
              options={YES_NO}
              value={a.signedConsent}
              onChange={(signedConsent) => set({ signedConsent })}
            />
          </>
        ) : null}
        {a.situation === "ground_ambulance" ? (
          <div>
            <label htmlFor="surprise-state" className="block text-lg font-bold">
              Which state was the ride in?
            </label>
            <p className="mt-1 text-ink-soft">Some states protect you from surprise ambulance bills.</p>
            <select id="surprise-state" className="mt-2 rounded-md border border-rule-strong bg-card px-3 py-2.5" value={stateCode} onChange={(e) => setStateCode(e.target.value)}>
              <option value="">Choose a state</option>
              {Object.entries(STATE_NAMES)
                .sort((x, y) => x[1].localeCompare(y[1]))
                .map(([code, name]) => (
                  <option key={code} value={code}>
                    {name}
                  </option>
                ))}
            </select>
          </div>
        ) : null}
      </div>
      <div className="lg:sticky lg:top-6 lg:self-start">
        {result ? (
          <ResultCard {...result} />
        ) : (
          <div className="rounded-lg bg-primary-faint p-6">
            <h2 className="text-xl font-bold">Answer two questions</h2>
            <p className="mt-2 text-ink-soft">We&apos;ll tell you whether the federal No Surprises Act likely protects you, what you should owe, and what to do next. Nothing you choose leaves this device.</p>
          </div>
        )}
      </div>
    </div>
  );
}
