"use client";

import { useEffect, useRef, useState } from "react";
import { summarizeWithClaude } from "@/lib/claude/client";
import { claudeStatus } from "@/lib/claude/status";
import type { SummaryRequest } from "@/lib/claude/requests";

/**
 * An optional summary written by Claude, offered only when the site has the
 * Claude reader on. Nothing is sent until the person asks.
 */
export function ClaudeSummary({ facts }: { facts: SummaryRequest }) {
  const [available, setAvailable] = useState(false);
  const [state, setState] = useState<"idle" | "writing" | "done" | "unavailable">("idle");
  const [summary, setSummary] = useState("");
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    let live = true;
    void claudeStatus().then((s) => live && setAvailable(s === "on"));
    return () => {
      live = false;
      abort.current?.abort();
    };
  }, []);

  if (!available) return null;

  const write = async () => {
    abort.current = new AbortController();
    setState("writing");
    const text = await summarizeWithClaude(facts, abort.current.signal);
    if (text) {
      setSummary(text);
      setState("done");
    } else setState("unavailable");
  };

  return (
    <div className="mt-5 max-w-3xl rounded-lg border border-rule p-5">
      {state === "done" ? (
        <>
          <h3 className="font-bold">Claude&apos;s summary</h3>
          <p className="mt-2 text-lg">{summary}</p>
          <p className="mt-2 text-sm text-ink-soft">Written by Claude from the findings above. It can make mistakes; the findings are what count.</p>
        </>
      ) : (
        <>
          <button type="button" className="btn btn-secondary" disabled={state === "writing"} onClick={write}>
            {state === "writing" ? "Writing the summary…" : "Write a summary with Claude"}
          </button>
          <p className="mt-2 text-sm text-ink-soft">
            Sends the findings and totals above (no pages, names or account numbers) to Anthropic&apos;s Claude to write a short summary.
          </p>
          <p role="status" aria-live="polite" className="mt-1 min-h-5 text-sm">
            {state === "unavailable" ? "Claude isn't available right now. The summary above was written on this device." : ""}
          </p>
        </>
      )}
    </div>
  );
}
