/**
 * Plants one known billing error in a scenario, or cleans a scenario so it has
 * none, using the real Medicare data (MUE limits, NCCI pairs, HCPCS dates).
 * The truth records which rule should fire and on which lines.
 */
import { addDays } from "../../src/lib/dates";
import { ncciActiveOn } from "../../src/lib/data/loader";
import { billSetting } from "../../src/lib/rules/setting";
import type { RuleData, Setting } from "../../src/lib/rules/types";
import type { CaseDocument } from "../../src/lib/model";
import { Rng } from "./random";
import type { Scenario, SeededError, TruthLine } from "./scenario";

export type ErrorKind = "DUP-01" | "UNITS-01" | "NCCI-01" | "CODE-01" | "DATE-01" | "ROOM-01" | "MATH-01";

/** A minimal case document built straight from scenario lines, for data lookups. */
export function scenarioDoc(s: Scenario): CaseDocument {
  return {
    id: s.id,
    name: s.id,
    kind: "itemized_bill",
    source: "sample",
    pageCount: 1,
    header: { totals: {}, admissionDate: s.admissionDate, dischargeDate: s.dischargeDate },
    lines: s.lines.map((l, i) => ({
      id: `${s.id}-${i}`,
      docId: s.id,
      date: l.date,
      revenueCode: s.encounter === "physician" ? undefined : l.revenueCode,
      code: l.code,
      codeType: l.codeType,
      modifiers: l.modifiers,
      description: l.description,
      units: l.units,
      amountCents: l.amountCents,
      kind: l.kind,
      confidence: 1,
      fieldConfidence: {},
      flags: {},
    })),
    readerVersion: "synth",
    readAt: "2026-12-28T00:00:00Z",
    notes: [],
  };
}

export function settingOf(s: Scenario): Setting {
  return billSetting(scenarioDoc(s));
}

function recomputeTotals(s: Scenario) {
  const charges = s.lines.reduce((sum, l) => sum + (l.kind === "charge" ? l.amountCents : 0), 0);
  const credits = s.totals.insurancePaymentsCents + s.totals.adjustmentsCents + s.totals.patientPaymentsCents;
  const due = charges + credits;
  if (due < 0) {
    s.totals.adjustmentsCents -= due;
  }
  s.totals.chargesCents = charges;
  s.totals.amountDueCents = charges + s.totals.insurancePaymentsCents + s.totals.adjustmentsCents + s.totals.patientPaymentsCents;
}

/** Removes lines that would break a Medicare rule, so a "clean" bill is really clean. */
export function cleanScenario(s: Scenario, data: RuleData): Scenario {
  const setting = settingOf(s);
  let lines = [...s.lines];
  // Collapse same-day repeats of a code into one line within its daily limit.
  const seen = new Map<string, TruthLine>();
  lines = lines.filter((l) => {
    if (!l.code) return true;
    const key = `${l.date}|${l.code}`;
    const prev = seen.get(key);
    if (prev) return false;
    seen.set(key, l);
    return true;
  });
  for (const l of lines) {
    if (!l.code) continue;
    const limit = data.mue?.(l.code, setting);
    if (limit && l.units > limit.max) {
      l.units = Math.max(1, limit.max);
      l.amountCents = l.unitPriceCents * l.units;
    }
  }
  // Drop the column 2 code of any NCCI pair on the same day.
  if (setting === "outpatient_hospital" || setting === "professional") {
    const drop = new Set<TruthLine>();
    for (const a of lines) {
      if (!a.code || drop.has(a)) continue;
      const edits = data.ncci?.(a.code, setting) ?? [];
      for (const b of lines) {
        if (b === a || !b.code || b.date !== a.date || drop.has(b)) continue;
        if (edits.some((e) => e.column2 === b.code && ncciActiveOn(e, b.date))) drop.add(b);
      }
    }
    lines = lines.filter((l) => !drop.has(l));
  }
  // Drop codes that aren't valid on their date.
  lines = lines.filter((l) => {
    if (!l.code) return true;
    if (/^[A-V]\d{4}$/.test(l.code)) return data.hcpcsValidOn?.(l.code, l.date) !== false;
    return data.knownCode?.(l.code, Number(l.date.slice(0, 4))) !== false;
  });
  const out = { ...s, lines, seededErrors: [] };
  recomputeTotals(out);
  return out;
}

/** Which planted errors make sense for this kind of bill. */
export function possibleErrors(s: Scenario): ErrorKind[] {
  const kinds: ErrorKind[] = ["DUP-01", "MATH-01"];
  const setting = settingOf(s);
  if (setting === "outpatient_hospital" || setting === "professional") kinds.push("NCCI-01");
  // Physician statements in the generator don't print a quantity column, so a units error isn't visible.
  if ((setting === "outpatient_hospital" || setting === "professional") && s.encounter !== "physician") kinds.push("UNITS-01");
  if (s.lines.some((l) => l.code && /^[A-V]\d{4}$/.test(l.code))) kinds.push("CODE-01");
  if (s.admissionDate && s.dischargeDate) kinds.push("DATE-01", "ROOM-01");
  return kinds;
}

/** Plants one error. Returns null if this scenario can't take that kind of error. */
export function plantError(s: Scenario, kind: ErrorKind, data: RuleData, rng: Rng, candidateCodes: string[]): Scenario | null {
  const out: Scenario = { ...s, lines: s.lines.map((l) => ({ ...l })), totals: { ...s.totals }, seededErrors: [] };
  const setting = settingOf(out);
  const coded = out.lines.filter((l) => l.code && l.kind === "charge");
  const record = (lineIndexes: number[], note: string) => {
    const error: SeededError = { rule: kind, lineIndexes, note };
    out.seededErrors = [error];
  };
  switch (kind) {
    case "DUP-01": {
      const target = coded.length ? rng.pick(coded) : rng.pick(out.lines);
      const index = out.lines.indexOf(target);
      out.lines.splice(index + 1, 0, { ...target });
      record([index, index + 1], `${target.code ?? target.description} listed twice`);
      break;
    }
    case "UNITS-01": {
      const options = coded.filter((l) => {
        const m = data.mue?.(l.code!, setting);
        return m && m.max <= 6 && m.indicator !== 1;
      });
      if (!options.length) return null;
      const target = rng.pick(options);
      const limit = data.mue!(target.code!, setting)!;
      target.units = limit.max + rng.int(1, 3);
      target.amountCents = target.unitPriceCents * target.units;
      record([out.lines.indexOf(target)], `${target.code} billed ${target.units} units, limit ${limit.max}`);
      break;
    }
    case "NCCI-01": {
      for (const a of rng.shuffle(coded)) {
        const edits = (data.ncci?.(a.code!, setting) ?? []).filter((e) => !e.modifierAllowed && ncciActiveOn(e, a.date) && candidateCodes.includes(e.column2));
        if (!edits.length) continue;
        const edit = rng.pick(edits);
        if (out.lines.some((l) => l.code === edit.column2 && l.date === a.date)) continue;
        const price = rng.int(4000, 40000);
        const added: TruthLine = {
          date: a.date,
          revenueCode: a.revenueCode,
          code: edit.column2,
          codeType: /^\d/.test(edit.column2) ? "cpt" : "hcpcs",
          modifiers: [],
          description: `SERVICE ${edit.column2}`,
          units: 1,
          unitPriceCents: price,
          amountCents: price,
          kind: "charge",
          category: a.category,
        };
        const index = out.lines.indexOf(a) + 1;
        out.lines.splice(index, 0, added);
        record([index], `${edit.column2} billed with ${a.code}`);
        break;
      }
      if (!out.seededErrors.length) return null;
      break;
    }
    case "CODE-01": {
      const target = coded.find((l) => /^[A-V]\d{4}$/.test(l.code!));
      if (!target) return null;
      // A HCPCS code that ended before the date of service.
      const ended = candidateCodes.find((c) => /^[A-V]\d{4}$/.test(c) && data.hcpcsValidOn?.(c, target.date) === false);
      if (!ended) return null;
      target.code = ended;
      record([out.lines.indexOf(target)], `${ended} not valid on ${target.date}`);
      break;
    }
    case "DATE-01": {
      if (!out.dischargeDate) return null;
      const target = rng.pick(coded.length ? coded : out.lines);
      const added = { ...target, date: addDays(out.dischargeDate, rng.int(2, 6)) };
      out.lines.push(added);
      record([out.lines.length - 1], `charge dated ${added.date} after discharge`);
      break;
    }
    case "ROOM-01": {
      const room = out.lines.find((l) => l.category === "room");
      if (!room || !out.dischargeDate) return null;
      if (room.units > 1) {
        room.units += 1;
        room.amountCents = room.unitPriceCents * room.units;
        record([out.lines.indexOf(room)], "one extra room day");
      } else {
        out.lines.push({ ...room, date: out.dischargeDate });
        record([out.lines.length - 1], "room charged on the discharge day");
      }
      break;
    }
    case "MATH-01": {
      recomputeTotals(out);
      const extra = rng.pick([2500, 10000, 25000, 50000]);
      out.totals.amountDueCents += extra;
      record([], `amount due ${extra} too high`);
      return out;
    }
  }
  recomputeTotals(out);
  return out;
}
