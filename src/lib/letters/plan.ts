/**
 * The step-by-step plan (C.4 step 6): one step per letter or call, covering
 * every finding it helps with, ordered by deadline first, then by how sure we
 * are and how much money is involved.
 */
import { totalImpact } from "@/lib/rules/engine";
import type { Confidence, Finding } from "@/lib/rules/types";
import { letterById, scriptById } from "./library";

export type PlanStep = {
  id: string;
  title: string;
  /** What the step covers, in plain words. */
  covers: string[];
  deadline?: { date: string; label: string; basis: string };
  letter?: string;
  script?: string;
  link?: { label: string; href: string };
  amountCents: number;
  confidence: Confidence;
};

const RANK: Record<Confidence, number> = { likely_mistake: 0, worth_asking: 1, your_rights: 2, next_step: 3, good_to_know: 4 };

export function buildPlan(findings: Finding[]): PlanStep[] {
  const steps = new Map<string, PlanStep>();
  for (const f of findings) {
    const letter = f.nextSteps.find((s) => s.kind === "letter");
    const call = f.nextSteps.find((s) => s.kind === "call");
    const info = f.nextSteps.find((s) => s.kind === "info");
    const key = letter ? `letter:${letter.template}` : call ? `call:${call.script}` : info ? `info:${info.href}` : null;
    if (!key) continue;
    const step: PlanStep = steps.get(key) ?? {
      id: key,
      title: letter ? (letterById(letter.template)?.title ?? letter.label) : call ? (scriptById(call.script)?.title ?? call.label) : info!.label,
      covers: [],
      letter: letter?.kind === "letter" ? letter.template : undefined,
      script: call?.kind === "call" ? call.script : undefined,
      link: !letter && !call && info?.kind === "info" ? { label: info.label, href: info.href } : undefined,
      amountCents: 0,
      confidence: f.confidence,
    };
    step.covers.push(f.title);
    if (!step.script && call?.kind === "call") step.script = call.script;
    if (f.deadline && (!step.deadline || f.deadline.date < step.deadline.date)) step.deadline = f.deadline;
    if (RANK[f.confidence] < RANK[step.confidence]) step.confidence = f.confidence;
    if (f.confidence === "likely_mistake" || f.confidence === "worth_asking") step.amountCents += totalImpact(f);
    steps.set(key, step);
  }
  return [...steps.values()].sort((a, b) => {
    if (a.deadline && b.deadline) return a.deadline.date.localeCompare(b.deadline.date);
    if (a.deadline || b.deadline) return a.deadline ? -1 : 1;
    return RANK[a.confidence] - RANK[b.confidence] || b.amountCents - a.amountCents;
  });
}
