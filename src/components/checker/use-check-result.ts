"use client";

import { useEffect, useState } from "react";
import { pruneAnswers } from "@/lib/checker/questions";
import { browserFetcher, loadRuleData } from "@/lib/data/loader";
import { billSummary } from "@/lib/explain/summary";
import type { CaseDocument } from "@/lib/model";
import { runRules, summarize, type SavingsSummary } from "@/lib/rules/engine";
import { fairPriceRows, type FairPriceRow } from "@/lib/rules/price-01";
import type { Answers, Finding, RuleData } from "@/lib/rules/types";

export type CheckResult = {
  findings: Finding[];
  savings: SavingsSummary;
  prices: FairPriceRow[];
  summary: string[];
  data: RuleData;
  /** The answers the checks used (answers to hidden questions dropped). */
  answers: Answers;
};

/** Runs every check on the device, loading only the data files this bill needs. */
export function useCheckResult(documents: CaseDocument[], answers: Answers) {
  const [state, setState] = useState<{ key: string; result: CheckResult | null; error: string | null } | null>(null);
  const key = `${documents.length}:${JSON.stringify(answers)}`;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        // Answers to questions that no longer apply never reach the checks.
        const used = pruneAnswers(documents, answers);
        const c = { documents, answers: used };
        const data = await loadRuleData(c, browserFetcher);
        const findings = runRules(c, data);
        const savings = summarize(findings, documents);
        const prices = fairPriceRows({ case: c, data });
        if (!cancelled) setState({ key, result: { findings, savings, prices, summary: billSummary(documents, findings, savings), data, answers: used }, error: null });
      } catch {
        if (!cancelled) setState({ key, result: null, error: "We couldn't load the data we check bills against. Check your connection and try again." });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [documents, answers, key]);

  return { result: state?.result ?? null, error: state?.error ?? null };
}
