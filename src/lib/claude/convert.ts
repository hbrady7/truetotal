/**
 * Turns the Claude reader's output into a CaseDocument, checking every value:
 * the model's output is treated like any other untrusted input. Anything that
 * doesn't fit the model is dropped or marked for the person to check.
 */
import type { BillLine, CaseDocument, Eob, EobLine, HeaderFacts, LineField } from "@/lib/model";
import { newId } from "@/lib/model/constants";
import type { ClaudeDocument, ClaudeLine } from "./schema";

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const MAX_CENTS = 100_000_000_00;

function isoDate(value: string | null | undefined): string | undefined {
  if (!value || !ISO.test(value)) return undefined;
  const d = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value ? undefined : value;
}

function money(value: number | null | undefined): number | undefined {
  return typeof value === "number" && Number.isSafeInteger(value) && Math.abs(value) <= MAX_CENTS ? value : undefined;
}

function text(value: string | null | undefined, max: number): string | undefined {
  const t = value?.replace(/\s+/g, " ").trim();
  return t ? t.slice(0, max) : undefined;
}

function revenue(value: string | null | undefined): string | undefined {
  const digits = value?.replace(/\D/g, "") ?? "";
  return digits.length >= 3 && digits.length <= 4 ? digits.padStart(4, "0") : undefined;
}

const LINE_CONFIDENCE = { high: 0.95, medium: 0.85, low: 0.6 } as const;
/** Fields Claude says it couldn't read clearly go under the "Check this" line. */
const UNSURE_FIELD = 0.5;

function toLine(line: ClaudeLine, docId: string): BillLine | null {
  const amountCents = money(line.amountCents);
  if (amountCents === undefined) return null;
  const base = LINE_CONFIDENCE[line.confidence] ?? 0.6;
  const fieldConfidence: Partial<Record<LineField, number>> = {};
  for (const field of ["date", "revenueCode", "code", "modifiers", "description", "units", "amount"] as const) fieldConfidence[field] = base;
  for (const field of line.unsure ?? []) fieldConfidence[field] = UNSURE_FIELD;
  const date = isoDate(line.date);
  if (line.date && !date) fieldConfidence.date = UNSURE_FIELD;
  const code = text(line.code, 20)?.toUpperCase().replace(/\s+/g, "");
  const units = typeof line.units === "number" && line.units > 0 && line.units <= 100_000 ? line.units : 1;
  if (units !== line.units) fieldConfidence.units = UNSURE_FIELD;
  const kind = line.kind === "payment" || line.kind === "adjustment" ? line.kind : "charge";
  const modifiers = (line.modifiers ?? []).map((m) => m.trim().toUpperCase()).filter((m) => /^[A-Z0-9]{2}$/.test(m)).slice(0, 6);
  return {
    id: newId("line"),
    docId,
    page: Number.isInteger(line.page) && line.page > 0 ? line.page : undefined,
    date,
    revenueCode: revenue(line.revenueCode),
    code,
    codeType: code ? (line.codeType ?? "unknown") : revenue(line.revenueCode) ? "revenue" : undefined,
    modifiers,
    description: text(line.description, 400) ?? "",
    units,
    // Credits are negative whatever sign the model used.
    amountCents: kind === "charge" ? amountCents : -Math.abs(amountCents),
    kind,
    insurancePaidCents: money(line.insurancePaidCents),
    adjustmentCents: money(line.adjustmentCents),
    patientBalanceCents: money(line.patientBalanceCents),
    confidence: Math.min(...Object.values(fieldConfidence)),
    fieldConfidence,
    flags: {},
  };
}

function toEobLine(line: NonNullable<ClaudeDocument["eob"]>["lines"][number]): EobLine {
  return {
    id: newId("eobline"),
    date: isoDate(line.date),
    code: text(line.code, 20),
    description: text(line.description, 400) ?? "",
    billedCents: money(line.billedCents),
    allowedCents: money(line.allowedCents),
    planPaidCents: money(line.planPaidCents),
    deductibleCents: money(line.deductibleCents),
    copayCents: money(line.copayCents),
    coinsuranceCents: money(line.coinsuranceCents),
    notCoveredCents: money(line.notCoveredCents),
    patientResponsibilityCents: money(line.patientResponsibilityCents),
    remarkCodes: (line.remarkCodes ?? []).map((c) => c.trim().slice(0, 12)).filter(Boolean).slice(0, 10),
    confidence: 0.9,
  };
}

export type ConvertInfo = { name: string; pageCount: number; model: string; now?: Date };

export function claudeToDocument(output: ClaudeDocument, info: ConvertInfo): CaseDocument {
  const docId = newId("doc");
  const h = output.header;
  const t = h?.totals ?? {};
  const positive = (v: number | null | undefined) => {
    const m = money(v);
    return m === undefined ? undefined : Math.abs(m);
  };
  const header: HeaderFacts = {
    provider: text(h?.provider, 200),
    statementDate: isoDate(h?.statementDate),
    dueDate: isoDate(h?.dueDate),
    accountNumber: text(h?.accountNumber, 60),
    admissionDate: isoDate(h?.admissionDate),
    dischargeDate: isoDate(h?.dischargeDate),
    serviceFromDate: isoDate(h?.serviceFromDate),
    serviceToDate: isoDate(h?.serviceToDate),
    insurerName: text(h?.insurerName, 200),
    mentionsInsurance: Boolean(h?.insurerName || t.insurancePaymentsCents),
    totals: {
      chargesCents: money(t.chargesCents),
      insurancePaymentsCents: positive(t.insurancePaymentsCents),
      adjustmentsCents: positive(t.adjustmentsCents),
      patientPaymentsCents: positive(t.patientPaymentsCents),
      amountDueCents: money(t.amountDueCents),
    },
  };
  let eob: Eob | undefined;
  if (output.eob) {
    const e = output.eob;
    eob = {
      claimNumber: text(e.claimNumber, 60),
      statementDate: header.statementDate,
      insurerName: header.insurerName,
      providerName: text(e.providerName, 200) ?? header.provider,
      networkStatus: e.networkStatus === "in" || e.networkStatus === "out" ? e.networkStatus : "unknown",
      lines: (e.lines ?? []).slice(0, 300).map(toEobLine),
      totals: {
        billedCents: money(e.totals?.billedCents),
        allowedCents: money(e.totals?.allowedCents),
        planPaidCents: money(e.totals?.planPaidCents),
        patientResponsibilityCents: money(e.totals?.patientResponsibilityCents),
      },
      denied: Boolean(e.denied),
    };
  }
  const lines = (output.lines ?? []).slice(0, 1000).flatMap((l) => toLine(l, docId) ?? []);
  const kind = output.eob ? "eob" : output.kind;
  return {
    id: docId,
    name: info.name.slice(0, 200),
    kind,
    source: "claude",
    pageCount: info.pageCount,
    header,
    lines,
    eob,
    readerVersion: `claude:${info.model}`,
    readAt: (info.now ?? new Date()).toISOString(),
    notes: [
      "Claude read this document. Check each line against your bill, especially lines marked \"Check this\".",
      ...(output.notes ?? []).map((n) => text(n, 300)).filter((n): n is string => Boolean(n)).slice(0, 3),
    ],
  };
}
