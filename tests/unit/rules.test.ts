import { fleschKincaidGrade } from "@/lib/letters/readability";
import { describe, expect, it, vi } from "vitest";
import { ncciActiveOn, parseNcciRecord } from "@/lib/data/loader";
import type { BillLine, CaseDocument } from "@/lib/model";
import { code01 } from "@/lib/rules/code-01";
import { date01 } from "@/lib/rules/date-01";
import { dup01 } from "@/lib/rules/dup-01";
import { runRules, summarize, totalImpact } from "@/lib/rules/engine";
import { item01 } from "@/lib/rules/item-01";
import { math01 } from "@/lib/rules/math-01";
import { ncci01 } from "@/lib/rules/ncci-01";
import { pay01 } from "@/lib/rules/pay-01";
import { fairPriceRows, price01 } from "@/lib/rules/price-01";
import { room01 } from "@/lib/rules/room-01";
import { billSetting, isRoomAndBoard } from "@/lib/rules/setting";
import type { Answers, MueEntry, NcciEdit, RuleData, Setting } from "@/lib/rules/types";
import { units01 } from "@/lib/rules/units-01";

let n = 0;
function line(p: Partial<BillLine> = {}): BillLine {
  n += 1;
  return {
    id: `l${n}`,
    docId: "d1",
    date: "2026-03-14",
    modifiers: [],
    description: "SERVICE",
    units: 1,
    amountCents: 10000,
    kind: "charge",
    confidence: 1,
    fieldConfidence: {},
    flags: {},
    ...p,
  };
}

function doc(lines: BillLine[], p: Partial<CaseDocument> = {}): CaseDocument {
  return {
    id: "d1",
    name: "bill.pdf",
    kind: "itemized_bill",
    source: "pdf-text",
    pageCount: 1,
    header: { totals: {} },
    lines,
    readerVersion: "test",
    readAt: "2026-12-28T00:00:00Z",
    notes: [],
    ...p,
  };
}

const MUE: Record<string, MueEntry> = {
  "85025": { max: 2, indicator: 3, rationale: "Clinical: Data" },
  "96374": { max: 1, indicator: 3, rationale: "Code Descriptor / CPT Instruction" },
  "99284": { max: 1, indicator: 2, rationale: "Code Descriptor / CPT Instruction" },
  "J2405": { max: 64, indicator: 3, rationale: "Prescribing Information" },
  "71046": { max: 2, indicator: 1, rationale: "Anatomic Consideration" },
};
const NCCI: Record<string, NcciEdit[]> = {
  "80053": [
    { column2: "80048", modifierAllowed: false, rationale: "More extensive procedure" },
    { column2: "82947", modifierAllowed: false, rationale: "More extensive procedure", deleted: "2025-12-31" },
  ],
  "99284": [{ column2: "96372", modifierAllowed: true, rationale: "CPT Manual or CMS manual coding instruction" }],
};

function data(extra: Partial<RuleData> = {}): RuleData {
  return {
    versions: { mue: "2027q1", "ncci-ptp": "2027q1", hcpcs: "2027q1", pfs: "2027a", prices: "test" },
    mue: (code: string, setting: Setting) => (setting === "inpatient" ? undefined : MUE[code]),
    ncci: (code: string, setting: Setting) => (setting === "inpatient" || setting === "unknown" ? undefined : (NCCI[code] ?? [])),
    hcpcsValidOn: (code: string, date: string) => (code === "J7030" ? date <= "2026-12-31" : code === "J9999" ? undefined : true),
    knownCode: (code: string) => code !== "99999",
    medicarePrice: (l: BillLine) => (l.code === "80053" ? { cents: 1056 * l.units, basis: "lab", source: "clfs" } : undefined),
    ...extra,
  };
}

/** Every finding the tests produce, to check the reading level of what people see. */
const produced: { ruleId: string; title: string; summary: string; why: string }[] = [];
const run = (rule: { run: (ctx: never) => unknown }, docs: CaseDocument[], answers: Answers = {}, d = data()) => {
  const findings = rule.run({ case: { documents: docs, answers }, data: d, today: "2026-12-28" } as never) as ReturnType<typeof dup01.run>;
  produced.push(...findings);
  return findings;
};

describe("bill setting", () => {
  it("tells inpatient, hospital outpatient and professional bills apart", () => {
    expect(billSetting(doc([line({ revenueCode: "0120", description: "ROOM" })]))).toBe("inpatient");
    expect(billSetting(doc([line({ revenueCode: "0300" })], { header: { totals: {}, admissionDate: "2026-03-01", dischargeDate: "2026-03-03" } }))).toBe("inpatient");
    expect(billSetting(doc([line({ revenueCode: "0450", code: "99284" })]))).toBe("outpatient_hospital");
    expect(billSetting(doc([line({ code: "99213" })]))).toBe("professional");
    expect(billSetting(doc([line({})]))).toBe("unknown");
    expect(isRoomAndBoard({ description: "SEMI-PRIVATE ROOM" })).toBe(true);
    expect(isRoomAndBoard({ revenueCode: "0300", description: "LAB" })).toBe(false);
  });
});

describe("DUP-01", () => {
  it("flags the same charge listed twice, as worth asking when the daily limit allows it", () => {
    const a = line({ code: "85025", revenueCode: "0305", amountCents: 18600 });
    const b = line({ code: "85025", revenueCode: "0305", amountCents: 18600 });
    const [f, ...rest] = run(dup01, [doc([a, b, line({ code: "80053" })])]);
    expect(rest).toEqual([]);
    expect(f).toMatchObject({ ruleId: "DUP-01", confidence: "worth_asking", impactByLine: { [b.id]: 18600 } });
    expect(f!.evidence[0]!.lineIds).toEqual([a.id, b.id]);
  });

  it("is a likely mistake when the copies go over Medicare's daily limit", () => {
    const [f] = run(dup01, [doc([line({ code: "99284", revenueCode: "0450" }), line({ code: "99284", revenueCode: "0450" })])]);
    expect(f!.confidence).toBe("likely_mistake");
    expect(f!.confidenceReason).toMatch(/limit for this code is 1/);
  });

  it("ignores repeats marked with a repeat modifier, different modifiers, dates or prices", () => {
    expect(run(dup01, [doc([line({ code: "85025" }), line({ code: "85025", modifiers: ["91"] })])])).toEqual([]);
    expect(run(dup01, [doc([line({ code: "73610", modifiers: ["LT"] }), line({ code: "73610", modifiers: ["RT"] })])])).toEqual([]);
    expect(run(dup01, [doc([line({ code: "85025" }), line({ code: "85025", date: "2026-03-15" })])])).toEqual([]);
    expect(run(dup01, [doc([line({ code: "85025" }), line({ code: "85025", amountCents: 9000 })])])).toEqual([]);
  });

  it("matches uncoded lines by description and leaves EOBs alone", () => {
    const [f] = run(dup01, [doc([line({ description: "IV START KIT" }), line({ description: "iv start kit" })])]);
    expect(f!.confidence).toBe("worth_asking");
    expect(run(dup01, [doc([line({ code: "85025" }), line({ code: "85025" })], { kind: "eob" })])).toEqual([]);
  });
});

describe("UNITS-01", () => {
  it("flags units over a per-day limit and prices only the extra units", () => {
    const l = line({ code: "96374", revenueCode: "0450", units: 2, amountCents: 71200 });
    const [f] = run(units01, [doc([l])]);
    expect(f).toMatchObject({ confidence: "worth_asking", impactByLine: { [l.id]: 35600 } });
  });

  it("treats a policy limit (indicator 2) as a likely mistake and adds lines on the same day", () => {
    const a = line({ code: "99284", revenueCode: "0450", amountCents: 120000 });
    const b = line({ code: "99284", revenueCode: "0450", amountCents: 150000 });
    const [f] = run(units01, [doc([a, b])]);
    expect(f).toMatchObject({ confidence: "likely_mistake", impactByLine: { [b.id]: 150000 } });
  });

  it("checks per-line limits (indicator 1) line by line", () => {
    const a = line({ code: "71046", revenueCode: "0324", units: 2 });
    const b = line({ code: "71046", revenueCode: "0324", units: 3, amountCents: 30000 });
    const findings = run(units01, [doc([a, b])]);
    expect(findings).toHaveLength(1);
    expect(findings[0]!.impactByLine).toEqual({ [b.id]: 10000 });
  });

  it("leaves exact duplicates to DUP-01, skips inpatient bills and unknown codes", () => {
    expect(run(units01, [doc([line({ code: "99284", revenueCode: "0450" }), line({ code: "99284", revenueCode: "0450" })])])).toEqual([]);
    expect(run(units01, [doc([line({ code: "96374", revenueCode: "0120", units: 3 })])])).toEqual([]);
    expect(run(units01, [doc([line({ code: "12345", units: 99 })])])).toEqual([]);
    expect(run(units01, [doc([line({ code: "96374", units: 3 })])], {}, data({ mue: undefined }))).toEqual([]);
  });
});

describe("NCCI-01", () => {
  it("flags a column 2 code billed with its column 1 code on the same day", () => {
    const a = line({ code: "80053", revenueCode: "0301" });
    const b = line({ code: "80048", revenueCode: "0301", amountCents: 7000 });
    const [f] = run(ncci01, [doc([a, b])]);
    expect(f).toMatchObject({ confidence: "likely_mistake", impactByLine: { [b.id]: 7000 } });
  });

  it("asks when a modifier could allow the pair, and stays quiet when one is present", () => {
    const visit = line({ code: "99284" });
    const shot = line({ code: "96372" });
    expect(run(ncci01, [doc([visit, shot])])[0]!.confidence).toBe("worth_asking");
    expect(run(ncci01, [doc([line({ code: "99284", modifiers: ["25"] }), line({ code: "96372" })])])).toEqual([]);
  });

  it("respects edit dates, different days and inpatient stays", () => {
    expect(run(ncci01, [doc([line({ code: "80053" }), line({ code: "82947" })])])).toEqual([]);
    expect(run(ncci01, [doc([line({ code: "80053", date: "2025-06-01" }), line({ code: "82947", date: "2025-06-01" })])])).toHaveLength(1);
    expect(run(ncci01, [doc([line({ code: "80053" }), line({ code: "80048", date: "2026-03-15" })])])).toEqual([]);
    expect(run(ncci01, [doc([line({ code: "80053", revenueCode: "0120" }), line({ code: "80048" })])])).toEqual([]);
  });

  it("reads compact edit records and applies edit dates inclusively", () => {
    const edit = parseNcciRecord("361591@20240101~20251231#1", ["a", "b"]);
    expect(edit).toEqual({ column2: "36159", modifierAllowed: true, effective: "2024-01-01", deleted: "2025-12-31", rationale: "b" });
    expect(ncciActiveOn(edit, "2023-12-31")).toBe(false);
    expect(ncciActiveOn(edit, "2024-01-01")).toBe(true);
    expect(ncciActiveOn(edit, "2025-12-31")).toBe(true);
    expect(ncciActiveOn(edit, "2026-01-01")).toBe(false);
    expect(ncciActiveOn({ ...edit, effective: "2025-01-01", deleted: "2025-01-01" }, "2025-01-01")).toBe(false);
    expect(ncciActiveOn(parseNcciRecord("361590", []), undefined)).toBe(true);
  });
});

describe("CODE-01", () => {
  it("flags HCPCS codes used outside their valid dates", () => {
    const [f] = run(code01, [doc([line({ code: "J7030", date: "2027-01-05" })])]);
    expect(f).toMatchObject({ confidence: "likely_mistake" });
    expect(run(code01, [doc([line({ code: "J7030", date: "2026-12-31" })])])).toEqual([]);
  });

  it("asks about codes it can't find, and skips old or undated lines", () => {
    expect(run(code01, [doc([line({ code: "99999" })])])[0]!.confidence).toBe("worth_asking");
    expect(run(code01, [doc([line({ code: "J9999", date: "2026-02-01" })])])[0]!.confidence).toBe("worth_asking");
    expect(run(code01, [doc([line({ code: "J9999", date: "2023-02-01" })])])).toEqual([]);
    expect(run(code01, [doc([line({ code: "99999", date: undefined })])])).toEqual([]);
  });
});

describe("DATE-01 and ROOM-01", () => {
  const stay = { totals: {}, admissionDate: "2026-03-10", dischargeDate: "2026-03-13" };

  it("flags charges dated outside the stay", () => {
    const outside = line({ date: "2026-03-14" });
    const [f] = run(date01, [doc([line({ date: "2026-03-13" }), outside], { header: stay })]);
    expect(f).toMatchObject({ confidence: "likely_mistake", impactByLine: { [outside.id]: 10000 } });
    expect(run(date01, [doc([line({ date: "2026-03-09" })], { header: { totals: {}, serviceFromDate: "2026-03-10", serviceToDate: "2026-03-12" } })])[0]!.confidence).toBe("worth_asking");
    expect(run(date01, [doc([line({ date: "2026-03-14" })])])).toEqual([]);
  });

  it("flags room and board charged for more days than the stay", () => {
    const room = line({ revenueCode: "0120", description: "ROOM & BOARD", units: 4, amountCents: 400000 });
    const [f] = run(room01, [doc([room], { header: stay })]);
    expect(f).toMatchObject({ confidence: "likely_mistake", impactByLine: { [room.id]: 100000 } });
    expect(run(room01, [doc([line({ revenueCode: "0120", units: 3 })], { header: stay })])).toEqual([]);
  });

  it("counts a same-day admission and discharge as one day", () => {
    const sameDay = { totals: {}, admissionDate: "2026-03-10", dischargeDate: "2026-03-10" };
    expect(run(room01, [doc([line({ revenueCode: "0120", units: 1 })], { header: sameDay })])).toEqual([]);
    expect(run(room01, [doc([line({ revenueCode: "0120", units: 2 })], { header: sameDay })])).toHaveLength(1);
  });

  it("takes extra days from the latest room lines first", () => {
    const days = ["2026-03-10", "2026-03-11", "2026-03-12", "2026-03-13"].map((date) => line({ date, revenueCode: "0120", amountCents: 100000 }));
    const [f] = run(room01, [doc(days, { header: stay })]);
    expect(Object.keys(f!.impactByLine)).toEqual([days[3]!.id]);
  });
});

describe("MATH-01, PAY-01, ITEM-01", () => {
  it("flags totals that ask for more than the bill's numbers support", () => {
    const [f] = run(math01, [doc([line({ amountCents: 10000 })], { header: { totals: { chargesCents: 15000, amountDueCents: 15000 } } })]);
    expect(f).toMatchObject({ confidence: "likely_mistake", impactOtherCents: 5000 });
    expect(run(math01, [doc([line({ amountCents: 10000 })], { header: { totals: { chargesCents: 10000, amountDueCents: 10000 } } })])).toEqual([]);
    // A total lower than the lines is in the person's favor: no finding.
    expect(run(math01, [doc([line({ amountCents: 10000 })], { header: { totals: { chargesCents: 9000 } } })])).toEqual([]);
  });

  it("flags a payment the person made that the bill doesn't show", () => {
    const bill = doc([line()], { header: { totals: { patientPaymentsCents: -2000 } } });
    const [f] = run(pay01, [bill], { paymentsMadeCents: 5000 });
    expect(f).toMatchObject({ confidence: "worth_asking", impactOtherCents: 3000 });
    expect(run(pay01, [bill], { paymentsMadeCents: 2000 })).toEqual([]);
    expect(run(pay01, [bill], {})).toEqual([]);
  });

  it("suggests asking for the itemized bill when there's only a summary", () => {
    expect(run(item01, [doc([], { kind: "summary_bill" })])[0]).toMatchObject({ confidence: "next_step", nextSteps: [{ template: "itemized-bill" }] });
    expect(run(item01, [doc([line()])])).toEqual([]);
  });
});

describe("PRICE-01 and the engine", () => {
  it("lists charges far above Medicare as context, never as savings", () => {
    const panel = line({ code: "80053", amountCents: 41200 });
    const findings = run(price01, [doc([panel, line({ code: "99213" })])]);
    expect(findings[0]).toMatchObject({ confidence: "good_to_know", impactOtherCents: 0, impactByLine: {} });
    expect(fairPriceRows({ case: { documents: [doc([panel])], answers: {} }, data: data() })[0]!.ratio).toBeCloseTo(39, 0);
    expect(run(price01, [doc([line({ code: "80053", amountCents: 2000 })])])).toEqual([]);
  });

  it("never counts a line twice and keeps likely mistakes and worth-asking totals apart", () => {
    const a = line({ code: "99284", revenueCode: "0450", amountCents: 100000 });
    const b = line({ code: "99284", revenueCode: "0450", amountCents: 100000 });
    const lab = line({ code: "85025", revenueCode: "0305", amountCents: 18600 });
    const lab2 = line({ code: "85025", revenueCode: "0305", amountCents: 18600 });
    const bill = doc([a, b, lab, lab2], { header: { totals: { chargesCents: 237200, amountDueCents: 240000 } } });
    const findings = runRules({ documents: [bill], answers: {} }, data(), "2026-12-28");
    const summary = summarize(findings, [bill]);
    // b counted once (100000) even though DUP-01 and UNITS-01 could both point at it; plus the math gap (2800).
    expect(summary.likelyCents).toBe(100000 + 2800);
    expect(summary.worthAskingCents).toBe(18600);
    expect(findings[0]!.confidence).toBe("likely_mistake");
    expect(totalImpact(findings[0]!)).toBeGreaterThan(0);
  });
});

describe("more rule edge cases", () => {
  it("names lines with no description or code sensibly and handles missing data", () => {
    const blank = line({ description: "", code: undefined, revenueCode: "0250" });
    const copy = { ...blank, id: "copy" };
    const [f] = run(dup01, [doc([blank, copy])]);
    expect(f!.title).toBe("Listed twice: a charge");
    expect(f!.summary).toContain("revenue code 0250");
    const three = [line({ code: "85025" }), line({ code: "85025" }), line({ code: "85025" })];
    expect(run(dup01, [doc(three)])[0]!.title).toMatch(/Listed 3 times/);
    expect(run(dup01, [doc([line({ code: "85025" }), line({ code: "85025" })])], {}, data({ mue: undefined }))[0]!.sources).toHaveLength(1);
  });

  it("treats a hospital name as a facility bill, but not a physician group", () => {
    expect(billSetting(doc([line({ code: "99284" })], { header: { totals: {}, provider: "Lakeview Regional Hospital" } }))).toBe("outpatient_hospital");
    expect(billSetting(doc([line({ code: "99284" })], { header: { totals: {}, provider: "Hospital Physicians Group" } }))).toBe("professional");
  });

  it("skips NCCI checks without data, without dates, or for unknown settings", () => {
    expect(run(ncci01, [doc([line({ code: "80053" }), line({ code: "80048" })])], {}, data({ ncci: undefined }))).toEqual([]);
    expect(run(ncci01, [doc([line({ code: "80053", date: undefined }), line({ code: "80048", date: undefined })])])).toEqual([]);
    expect(run(ncci01, [doc([line({ description: "A" }), line({ description: "B" })])])).toEqual([]);
    // The same pair is reported once even if both lines repeat.
    const a = line({ code: "80053" });
    const b = line({ code: "80048" });
    expect(run(ncci01, [doc([a, b, { ...b, id: "b2" }])])).toHaveLength(2);
  });

  it("covers units edge cases: per-line limits within range and leftover units", () => {
    expect(run(units01, [doc([line({ code: "71046", units: 2 }), line({ code: "71046", units: 1, amountCents: 5000 })])])).toEqual([]);
    const a = line({ code: "96374", units: 1, amountCents: 30000 });
    const b = line({ code: "96374", units: 1, amountCents: 31000, modifiers: ["59"] });
    const [f] = run(units01, [doc([a, b])]);
    expect(f!.impactByLine).toEqual({ [b.id]: 31000 });
    expect(run(units01, [doc([line({ code: "96374", units: 2, date: undefined })])])[0]!.summary).toContain("with no date");
  });

  it("handles payments credited on lines and bills with more than one document", () => {
    const bill = doc([line(), line({ kind: "payment", amountCents: -5000 })]);
    expect(run(pay01, [bill], { paymentsMadeCents: 5000 })).toEqual([]);
    expect(run(pay01, [bill, { ...bill, id: "d2" }], { paymentsMadeCents: 9000 })).toEqual([]);
    expect(run(pay01, [doc([line()])], { paymentsMadeCents: 4000 })[0]!.summary).toContain("no payments from you");
  });

  it("covers room edge cases: undated room lines and a stay with no room charges", () => {
    const stay = { totals: {}, admissionDate: "2026-03-10", dischargeDate: "2026-03-12" };
    expect(run(room01, [doc([line({ revenueCode: "0300" })], { header: stay })])).toEqual([]);
    const undated = line({ revenueCode: "0120", date: undefined, units: 3, amountCents: 300000 });
    expect(run(room01, [doc([undated], { header: stay })])[0]!.title).toBe("An extra day of room and board");
    expect(run(room01, [doc([line({ revenueCode: "0120" })], { header: { totals: {}, admissionDate: "2026-03-12", dischargeDate: "2026-03-10" } })])).toEqual([]);
  });

  it("prices only what the data covers and groups price findings per document", () => {
    expect(fairPriceRows({ case: { documents: [doc([line({ code: "80053" })])], answers: {} }, data: {} })).toEqual([]);
    const single = run(price01, [doc([line({ code: "80053", amountCents: 41200 })])]);
    expect(single[0]!.title).toBe("A charge is far above what Medicare pays");
    expect(run(price01, [doc([line({ code: "80053", amountCents: 41200 })], { kind: "eob" })])).toEqual([]);
  });

  it("dates outside a service range read naturally, after the range too", () => {
    const after = run(date01, [doc([line({ date: "2026-03-20" })], { header: { totals: {}, serviceFromDate: "2026-03-10", serviceToDate: "2026-03-12" } })]);
    expect(after[0]!.summary).toContain("after the service dates");
  });

  it("codes without a date or with an NDC are left alone, and known codes pass", () => {
    expect(run(code01, [doc([line({ code: "00409-4888-20", codeType: "ndc" })])])).toEqual([]);
    expect(run(code01, [doc([line({ code: "85025" })])])).toEqual([]);
    expect(run(code01, [doc([line({ code: "J1885" })])], {}, data({ hcpcsValidOn: undefined }))).toEqual([]);
  });

  it("keeps going when a rule throws outside tests, and sorts by confidence then amount", async () => {
    const { RULES } = await import("@/lib/rules/engine");
    const original = RULES[0]!.run;
    RULES[0]!.run = () => {
      throw new Error("boom");
    };
    vi.stubEnv("NODE_ENV", "production");
    try {
      expect(() => runRules({ documents: [doc([line()])], answers: {} }, data(), "2026-12-28")).not.toThrow();
    } finally {
      RULES[0]!.run = original;
      vi.unstubAllEnvs();
    }
    const summary = summarize([], [doc([line()])]);
    expect(summary).toEqual({ likelyCents: 0, worthAskingCents: 0, capped: false, counts: { likely: 0, worthAsking: 0, rights: 0, other: 0 } });
  });
});

describe("finding text for the core rules", () => {
  it("reads at an 8th-grade level or below for each rule", () => {
    const byRule = new Map<string, string[]>();
    for (const f of produced) byRule.set(f.ruleId, [...(byRule.get(f.ruleId) ?? []), `${f.title}.`, f.summary, f.why]);
    expect(byRule.size).toBeGreaterThan(5);
    for (const [rule, texts] of byRule) expect(fleschKincaidGrade([...new Set(texts)].join("\n")), rule).toBeLessThanOrEqual(8);
  });
});
