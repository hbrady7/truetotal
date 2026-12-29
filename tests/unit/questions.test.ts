import { describe, expect, it } from "vitest";
import { checkerReducer, initialState } from "@/lib/checker/state";
import { pruneAnswers, visibleQuestions } from "@/lib/checker/questions";
import type { BillLine, CaseDocument } from "@/lib/model";

function line(p: Partial<BillLine> = {}): BillLine {
  return { id: "l1", docId: "d1", modifiers: [], description: "X", units: 1, amountCents: 1000, kind: "charge", confidence: 1, fieldConfidence: {}, flags: {}, ...p };
}

function doc(lines: BillLine[], p: Partial<CaseDocument> = {}): CaseDocument {
  return { id: "d1", name: "bill", kind: "itemized_bill", source: "manual", pageCount: 0, header: { totals: {} }, lines, readerVersion: "t", readAt: "t", notes: [], ...p };
}

const hospital = doc([line({ revenueCode: "0450", code: "99284" })]);
const doctor = doc([line({ code: "99213" })]);

describe("which questions to ask", () => {
  it("always asks the basics", () => {
    const q = visibleQuestions([doctor], {});
    for (const id of ["coverage", "emergency", "zip", "firstBillDate", "paymentsMade", "inCollections", "onCreditReport", "householdSize", "annualIncome"] as const) expect(q.has(id)).toBe(true);
    expect(q.has("qmb")).toBe(false);
    expect(q.has("hospital")).toBe(false);
    expect(q.has("cashPrices")).toBe(true);
  });

  it("asks about networks, EOBs and denials only for people with coverage", () => {
    const q = visibleQuestions([doctor], { coverage: "employer_or_marketplace" });
    expect([...q]).toEqual(expect.arrayContaining(["providerInNetwork", "facilityInNetwork", "eobYouOwe", "claimDenied"]));
    expect(q.has("cashPrices")).toBe(false);
    expect(visibleQuestions([doctor], { coverage: "employer_or_marketplace", claimDenied: "yes" }).has("denialDate")).toBe(true);
    const withEob = visibleQuestions([doctor, doc([], { id: "e1", kind: "eob", eob: { networkStatus: "in", lines: [], totals: {} } })], { coverage: "medicaid" });
    expect(withEob.has("eobYouOwe")).toBe(false);
    expect(withEob.has("providerInNetwork")).toBe(false);
  });

  it("asks Medicare questions for Medicare and estimate questions for self-pay", () => {
    expect(visibleQuestions([doctor], { coverage: "dual" }).has("qmb")).toBe(true);
    expect(visibleQuestions([doctor], { coverage: "none" }).has("gotGoodFaithEstimate")).toBe(true);
    expect(visibleQuestions([doctor], { coverage: "none", gotGoodFaithEstimate: "yes" }).has("goodFaithEstimate")).toBe(true);
    expect(visibleQuestions([doctor], { coverage: "none", gotGoodFaithEstimate: "no" }).has("scheduledAhead")).toBe(true);
  });

  it("asks hospital and collection follow-ups only when they matter", () => {
    const q = visibleQuestions([hospital], { onCreditReport: "yes" });
    expect(q.has("hospital")).toBe(true);
    expect(q.has("assistance")).toBe(true);
    expect(q.has("lastPaymentDate")).toBe(true);
  });

  it("drops answers to questions no longer shown, including follow-ups", () => {
    const pruned = pruneAnswers([doctor], { coverage: "none", qmb: "yes", gotGoodFaithEstimate: "yes", goodFaithEstimateCents: 500, zip: "43210" });
    expect(pruned).toEqual({ coverage: "none", gotGoodFaithEstimate: "yes", goodFaithEstimateCents: 500, zip: "43210" });
    expect(pruneAnswers([doctor], { coverage: "medicaid", gotGoodFaithEstimate: "yes", goodFaithEstimateCents: 500 })).toEqual({ coverage: "medicaid" });
  });
});

describe("answers in the checker state", () => {
  it("merges answers and forgets cleared ones", () => {
    let s = checkerReducer(initialState, { type: "setAnswers", patch: { zip: "43210", coverage: "none" } });
    expect(s.answers).toEqual({ zip: "43210", coverage: "none" });
    s = checkerReducer(s, { type: "setAnswers", patch: { zip: undefined } });
    expect(s.answers).toEqual({ coverage: "none" });
    expect(checkerReducer(s, { type: "reset" }).answers).toEqual({});
  });
});

describe("editing an EOB", () => {
  it("creates EOB details when needed and merges totals", () => {
    const eobDoc = { id: "e1", name: "eob", kind: "eob" as const, source: "manual" as const, pageCount: 0, header: { totals: {} }, lines: [], readerVersion: "t", readAt: "t", notes: [] };
    let s = checkerReducer({ ...initialState, documents: [eobDoc] }, { type: "updateEob", docId: "e1", patch: { networkStatus: "in" } });
    expect(s.documents[0]!.eob).toEqual({ networkStatus: "in", lines: [], totals: {} });
    s = checkerReducer(s, { type: "updateEob", docId: "e1", patch: { totals: { patientResponsibilityCents: 1200 } } });
    s = checkerReducer(s, { type: "updateEob", docId: "e1", patch: { denied: true } });
    expect(s.documents[0]!.eob).toMatchObject({ networkStatus: "in", denied: true, totals: { patientResponsibilityCents: 1200 } });
  });
});
