import { describe, expect, it } from "vitest";
import { fleschKincaidGrade } from "@/lib/letters/readability";
import { loadHospitalList, loadRuleData, stateForZip, type Fetcher, type HospitalRow } from "@/lib/data/loader";
import type { BillLine, CaseDocument, Eob } from "@/lib/model";
import { agb01 } from "@/lib/rules/agb-01";
import { amb01 } from "@/lib/rules/amb-01";
import { amountDue, eobForBill, firstBill, firstServiceDate, networkStatus, sameProvider, showsInsurance, stateName } from "@/lib/rules/case";
import { ambulanceKind, ancillaryKind, isFacilityFee, isInterestOrFee } from "@/lib/rules/codes";
import { cr01 } from "@/lib/rules/cr-01";
import { appealPlan, denial01 } from "@/lib/rules/denial-01";
import { eca01 } from "@/lib/rules/eca-01";
import { eca02 } from "@/lib/rules/eca-02";
import { savingsCap, summarize } from "@/lib/rules/engine";
import { eob01 } from "@/lib/rules/eob-01";
import { eob02 } from "@/lib/rules/eob-02";
import { fac01 } from "@/lib/rules/fac-01";
import { fap01 } from "@/lib/rules/fap-01";
import { fap02 } from "@/lib/rules/fap-02";
import { fap03 } from "@/lib/rules/fap-03";
import { fap04 } from "@/lib/rules/fap-04";
import { gfe01 } from "@/lib/rules/gfe-01";
import { gfe02 } from "@/lib/rules/gfe-02";
import { int01 } from "@/lib/rules/int-01";
import { mcd01 } from "@/lib/rules/mcd-01";
import { LIMITING_CHARGE_FACTOR, mcr01 } from "@/lib/rules/mcr-01";
import { mcr02 } from "@/lib/rules/mcr-02";
import { nsa01 } from "@/lib/rules/nsa-01";
import { nsa02 } from "@/lib/rules/nsa-02";
import { nsa03 } from "@/lib/rules/nsa-03";
import { percentOfPoverty, povertyGuideline, povertyRegion } from "@/lib/rules/poverty";
import { price02 } from "@/lib/rules/price-02";
import { sol01 } from "@/lib/rules/sol-01";
import type { Answers, Finding, Hospital, PovertyGuidelines, Rule, RuleData } from "@/lib/rules/types";
import type { StateData } from "@/lib/states/schema";

let n = 0;
function line(p: Partial<BillLine> = {}): BillLine {
  n += 1;
  return {
    id: `l${n}`,
    docId: "d1",
    date: "2026-11-02",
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

/** A hospital bill: revenue codes make it a facility bill. */
function hospitalBill(due: number, p: Partial<CaseDocument> = {}, extra: Partial<CaseDocument["header"]> = {}): CaseDocument {
  return doc([line({ revenueCode: "0450", code: "99284", amountCents: due })], {
    header: { provider: "Cedarbrook Medical Center", statementDate: "2026-11-20", totals: { chargesCents: due, amountDueCents: due }, ...extra },
    ...p,
  });
}

/** A doctor's bill. */
function doctorBill(lines: BillLine[], totals: CaseDocument["header"]["totals"] = {}, p: Partial<CaseDocument> = {}): CaseDocument {
  return doc(lines, { header: { provider: "Maple Ridge Physicians Group", statementDate: "2026-11-20", totals }, ...p });
}

function eobDoc(eob: Partial<Eob>, p: Partial<CaseDocument> = {}): CaseDocument {
  return {
    ...doc([], { id: "e1", name: "eob.pdf", kind: "eob" }),
    eob: { networkStatus: "unknown", lines: [], totals: {}, ...eob },
    ...p,
  };
}

const cite = [{ title: "Example Stat. § 1", url: "https://legislature.example.gov/1", checked: "2026-12-28" }];

function stateData(p: Partial<StateData> = {}): StateData {
  return {
    state: "OH",
    name: "Ohio",
    lastVerified: "2026-12-28",
    surpriseBilling: {
      stateLaw: "partial",
      summary: "State plans cover out-of-network emergency care at in-network rates.",
      citations: cite,
      groundAmbulance: { protected: "yes", summary: "Ground ambulance companies can't balance bill people in state-regulated plans.", citations: cite },
    },
    charityCare: {
      stateLaw: "yes",
      summary: "Hospitals must give free care to people with income up to 200% of the poverty level.",
      freeCareUpToFplPercent: 200,
      discountUpToFplPercent: 400,
      appliesTo: "All licensed hospitals",
      citations: cite,
    },
    medicalDebt: {
      creditReporting: { status: "banned", summary: "Medical debt can't be reported to credit bureaus.", citations: cite },
      interestCap: { status: "capped", maxAnnualPercent: 3, summary: "Interest on medical debt is capped at 3% a year.", citations: cite },
      statuteOfLimitations: { years: 6, basis: "written contracts", summary: "A creditor has 6 years to sue on a written contract.", citations: cite },
      otherProtections: [],
    },
    facilityFees: { status: "limited", summary: "Hospitals can't charge facility fees for telehealth visits.", citations: cite },
    complaints: {
      insuranceDepartment: { name: "Example Department of Insurance", url: "https://insurance.example.gov", phone: null },
      attorneyGeneral: { name: "Example Attorney General", url: "https://ag.example.gov", phone: null },
      citations: [],
    },
    ...p,
  };
}

const POVERTY: PovertyGuidelines = {
  year: 2026,
  regions: {
    contiguous: { base: [15960, 21640, 27320, 33000, 38680, 44360, 50040, 55720], perAdditional: 5680 },
    alaska: { base: [19950, 27050, 34150, 41250, 48350, 55450, 62550, 69650], perAdditional: 7100 },
    hawaii: { base: [18360, 24890, 31420, 37950, 44480, 51010, 57540, 64070], perAdditional: 6530 },
  },
};

const NONPROFIT: Hospital = { ccn: "360001", name: "Cedarbrook Medical Center", city: "Springfield", zip: "43210", ownership: "np", type: "Acute Care Hospitals", emergency: true, state: "OH" };

function data(p: Partial<RuleData> = {}): RuleData {
  return { versions: { states: "s1", poverty: "2026", hospitals: "2026-10", pfs: "2027a" }, ...p };
}

/** Every finding the tests produce, to check the reading level of what people see. */
const produced: Finding[] = [];
const run = (rule: Rule, docs: CaseDocument[], answers: Answers = {}, d: RuleData = data(), today = "2026-12-28"): Finding[] => {
  const findings = rule.run({ case: { documents: docs, answers }, data: d, today });
  produced.push(...findings);
  return findings;
};

describe("case helpers", () => {
  it("reads what a bill asks for from the total, then from line balances", () => {
    expect(amountDue(doc([line()], { header: { totals: { amountDueCents: 500 } } }))).toBe(500);
    expect(amountDue(doc([line({ patientBalanceCents: 300 }), line({ patientBalanceCents: 200 })]))).toBe(500);
    expect(amountDue(doc([line()]))).toBeUndefined();
  });

  it("spots signs that a bill went to insurance", () => {
    expect(showsInsurance(doc([line()]))).toBe(false);
    expect(showsInsurance(doc([line()], { header: { totals: {}, mentionsInsurance: true } }))).toBe(true);
    expect(showsInsurance(doc([line()], { header: { totals: { insurancePaymentsCents: -100 } } }))).toBe(true);
    expect(showsInsurance(doc([line({ kind: "payment", amountCents: -500, description: "Insurance payment" })]))).toBe(true);
    expect(showsInsurance(doc([line({ insurancePaidCents: -40 })]))).toBe(true);
  });

  it("matches provider names by their distinctive words", () => {
    expect(sameProvider("Cedarbrook Medical Center", "CEDARBROOK MEDICAL CENTER INC")).toBe(true);
    expect(sameProvider("Cedarbrook Medical Center", "Maple Ridge Physicians")).toBe(false);
    expect(sameProvider("Medical Center", "General Hospital")).toBeUndefined();
    expect(sameProvider(undefined, "Cedarbrook")).toBeUndefined();
  });

  it("finds the first bill and first service dates", () => {
    const bill = hospitalBill(1000);
    expect(firstBill({ documents: [bill], answers: {} })).toEqual({ date: "2026-11-20", fromAnswer: false });
    expect(firstBill({ documents: [bill], answers: { firstBillDate: "2026-11-01" } })).toEqual({ date: "2026-11-01", fromAnswer: true });
    expect(firstBill({ documents: [doc([line()])], answers: {} })).toBeUndefined();
    expect(firstServiceDate(doc([line({ date: "2026-05-02" }), line({ date: "2026-05-01" })]))).toBe("2026-05-01");
  });

  it("pairs EOBs with bills by provider, or the only bill when names don't conflict", () => {
    const bill = hospitalBill(50000);
    const match = eobDoc({ providerName: "Cedarbrook Medical Ctr", networkStatus: "in", totals: { patientResponsibilityCents: 20000 } });
    expect(eobForBill({ documents: [bill, match], answers: {} }, bill)).toMatchObject({ youOweCents: 20000, network: "in", coversBill: true });
    const other = eobDoc({ providerName: "Harbor Point Imaging", totals: { patientResponsibilityCents: 1000 } });
    expect(eobForBill({ documents: [bill, other], answers: {} }, bill)).toBeUndefined();
    const unnamed = eobDoc({ lines: [{ id: "x", date: "2026-11-02", description: "", remarkCodes: [], confidence: 1, patientResponsibilityCents: 700 }] });
    expect(eobForBill({ documents: [bill, unnamed], answers: {} }, bill)).toMatchObject({ youOweCents: 700, coversBill: true });
    const noAmount = eobDoc({ lines: [{ id: "y", description: "", remarkCodes: [], confidence: 1 }] });
    expect(eobForBill({ documents: [bill, noAmount], answers: {} }, bill)).toBeUndefined();
    expect(eobForBill({ documents: [bill], answers: { eobYouOweCents: 900 } }, bill)).toMatchObject({ youOweCents: 900, fromAnswer: true });
    expect(eobForBill({ documents: [bill, hospitalBill(1, { id: "d2" })], answers: { eobYouOweCents: 900 } }, bill)).toBeUndefined();
  });

  it("takes network status from the EOB first, then from the answers", () => {
    expect(networkStatus({ providerInNetwork: "no" }, { network: "in" })).toBe("in");
    expect(networkStatus({ providerInNetwork: "no" })).toBe("out");
    expect(networkStatus({ providerInNetwork: "yes" })).toBe("in");
    expect(networkStatus({ providerInNetwork: "not_sure" })).toBe("unknown");
  });

  it("names the state, or says 'your state'", () => {
    expect(stateName(data({ state: { code: "OH", data: stateData() } }))).toBe("Ohio");
    expect(stateName(data({ state: { code: "TX", data: null } }))).toBe("Texas");
    expect(stateName(data({ state: { code: "PR", data: null } }))).toBe("your state");
    expect(stateName(data())).toBe("your state");
  });
});

describe("code groups", () => {
  it("recognizes air and ground ambulance lines", () => {
    expect(ambulanceKind({ code: "A0431", description: "" })).toBe("air");
    expect(ambulanceKind({ code: "A0429", description: "" })).toBe("ground");
    expect(ambulanceKind({ description: "Helicopter transport" })).toBe("air");
    expect(ambulanceKind({ revenueCode: "0540", description: "" })).toBe("ground");
    expect(ambulanceKind({ code: "99284", description: "ER visit" })).toBeNull();
  });

  it("recognizes the care the No Surprises Act calls ancillary", () => {
    expect(ancillaryKind({ code: "00142", modifiers: [] })).toBe("anesthesia");
    expect(ancillaryKind({ code: "74177", modifiers: [] })).toBe("radiology");
    expect(ancillaryKind({ code: "88305", modifiers: [] })).toBe("lab or pathology");
    expect(ancillaryKind({ code: "0012U", modifiers: [] })).toBe("lab or pathology");
    expect(ancillaryKind({ code: "99285", modifiers: [] })).toBe("emergency care");
    expect(ancillaryKind({ code: "99223", modifiers: [] })).toBe("hospital care");
    expect(ancillaryKind({ code: "99291", modifiers: [] })).toBe("critical care");
    expect(ancillaryKind({ code: "99468", modifiers: [] })).toBe("newborn care");
    expect(ancillaryKind({ code: "93306", modifiers: [] })).toBe("a heart test");
    expect(ancillaryKind({ code: "27447", modifiers: ["80"] })).toBe("an assistant surgeon");
    expect(ancillaryKind({ code: "27447", modifiers: [] })).toBeNull();
  });

  it("recognizes facility fees and interest", () => {
    expect(isFacilityFee({ code: "G0463", description: "" })).toBe(true);
    expect(isFacilityFee({ revenueCode: "0510", description: "" })).toBe(true);
    expect(isFacilityFee({ description: "Hospital facility fee" })).toBe(true);
    expect(isFacilityFee({ code: "99213", description: "Office visit" })).toBe(false);
    expect(isInterestOrFee({ description: "Late fee" })).toBe(true);
    expect(isInterestOrFee({ description: "FINANCE CHARGE" })).toBe(true);
    expect(isInterestOrFee({ description: "Interest" })).toBe(true);
    expect(isInterestOrFee({ description: "CBC with differential" })).toBe(false);
  });
});

describe("poverty guidelines", () => {
  it("uses the right table and adds people past 8", () => {
    expect(povertyRegion("AK")).toBe("alaska");
    expect(povertyRegion("HI")).toBe("hawaii");
    expect(povertyRegion("OH")).toBe("contiguous");
    expect(povertyGuideline(POVERTY, 4)).toBe(33000);
    expect(povertyGuideline(POVERTY, 10)).toBe(55720 + 2 * 5680);
    expect(povertyGuideline(POVERTY, 1, "AK")).toBe(19950);
    expect(povertyGuideline(POVERTY, 0)).toBeUndefined();
    expect(povertyGuideline(POVERTY, 2.5)).toBeUndefined();
  });

  it("gives income as a percent of the guideline, rounded down", () => {
    expect(percentOfPoverty(POVERTY, 4, 3_300_000)).toBe(100);
    expect(percentOfPoverty(POVERTY, 4, 6_599_900)).toBe(199);
    expect(percentOfPoverty(POVERTY, 4, -1)).toBeUndefined();
    expect(percentOfPoverty(POVERTY, 0, 100)).toBeUndefined();
  });
});

describe("EOB-01", () => {
  const bill = hospitalBill(50000);
  it("flags a bill above an in-network EOB as a likely mistake", () => {
    const eob = eobDoc({ providerName: "Cedarbrook Medical Center", networkStatus: "in", totals: { patientResponsibilityCents: 20000 } });
    const [f] = run(eob01, [bill, eob], { coverage: "employer_or_marketplace" });
    expect(f).toMatchObject({ confidence: "likely_mistake", impactOtherCents: 30000, impactScope: "d1:balance" });
    expect(f!.summary).toContain("$300.00 more");
  });

  it("is worth asking when the network is unknown or the EOB misses dates", () => {
    expect(run(eob01, [bill], { coverage: "employer_or_marketplace", eobYouOweCents: 10000 })[0]!.confidence).toBe("worth_asking");
    const partial = eobDoc({ networkStatus: "in", totals: { patientResponsibilityCents: 100 }, lines: [{ id: "z", date: "2026-10-01", description: "", remarkCodes: [], confidence: 1 }] });
    const [f] = run(eob01, [bill, partial], { coverage: "employer_or_marketplace" });
    expect(f!.confidence).toBe("worth_asking");
    expect(f!.confidenceReason).toContain("doesn't list every date");
  });

  it("trusts the answer about the network and treats Original Medicare notices as limits", () => {
    const [yes] = run(eob01, [bill], { coverage: "employer_or_marketplace", eobYouOweCents: 10000, providerInNetwork: "yes" });
    expect(yes!.confidence).toBe("likely_mistake");
    expect(yes!.summary).toContain("You told us");
    const [medicare] = run(eob01, [bill], { coverage: "original_medicare", eobYouOweCents: 10000 });
    expect(medicare!.confidenceReason).toContain("Medicare notice");
  });

  it("leaves out-of-network bills, small differences and uninsured people alone", () => {
    expect(run(eob01, [bill], { coverage: "employer_or_marketplace", eobYouOweCents: 10000, providerInNetwork: "no" })).toEqual([]);
    expect(run(eob01, [bill], { coverage: "employer_or_marketplace", eobYouOweCents: 49950, providerInNetwork: "yes" })).toEqual([]);
    expect(run(eob01, [bill], { coverage: "none", eobYouOweCents: 0 })).toEqual([]);
    expect(run(eob01, [hospitalBill(0)], { coverage: "employer_or_marketplace", eobYouOweCents: 0 })).toEqual([]);
    expect(run(eob01, [bill], { coverage: "employer_or_marketplace" })).toEqual([]);
  });
});

describe("EOB-02", () => {
  it("asks when an insured person's bill shows no sign of insurance", () => {
    const [f] = run(eob02, [hospitalBill(40000)], { coverage: "employer_or_marketplace" });
    expect(f).toMatchObject({ confidence: "worth_asking", impactOtherCents: 0 });
  });

  it("stays quiet when the bill went to insurance, there's an EOB, or there's no coverage", () => {
    expect(run(eob02, [hospitalBill(40000, {}, { mentionsInsurance: true })], { coverage: "medicaid" })).toEqual([]);
    expect(run(eob02, [hospitalBill(40000)], { coverage: "employer_or_marketplace", eobYouOweCents: 100 })).toEqual([]);
    expect(run(eob02, [hospitalBill(40000)], { coverage: "none" })).toEqual([]);
    expect(run(eob02, [hospitalBill(40000)], { coverage: "not_sure" })).toEqual([]);
    expect(run(eob02, [hospitalBill(0)], { coverage: "employer_or_marketplace" })).toEqual([]);
  });
});

describe("NSA-01", () => {
  const er = { coverage: "employer_or_marketplace", emergency: "yes" } as const;
  it("explains the emergency protection, with the amount when the EOB gives the in-network share", () => {
    const eob = eobDoc({ networkStatus: "out", totals: { patientResponsibilityCents: 25000 } });
    const [f] = run(nsa01, [hospitalBill(90000), eob], er);
    expect(f).toMatchObject({ confidence: "your_rights", impactOtherCents: 65000 });
    expect(f!.summary).toContain("outside your plan's network");
    expect(f!.summary).toContain("Your EOB says your share is $250.00");
  });

  it("speaks conditionally when the network is unknown", () => {
    const [f] = run(nsa01, [hospitalBill(90000)], er);
    expect(f!.summary).toContain("If the hospital or doctor was outside");
    expect(f!.impactOtherCents).toBe(0);
  });

  it("doesn't apply in network, outside emergencies, or to Medicare", () => {
    expect(run(nsa01, [hospitalBill(90000)], { ...er, providerInNetwork: "yes" })).toEqual([]);
    expect(run(nsa01, [hospitalBill(90000)], { ...er, emergency: "no" })).toEqual([]);
    expect(run(nsa01, [hospitalBill(90000)], { ...er, coverage: "original_medicare" })).toEqual([]);
    expect(run(nsa01, [hospitalBill(0)], er)).toEqual([]);
  });
});

describe("NSA-02", () => {
  const base = { coverage: "employer_or_marketplace", facilityInNetwork: "yes", providerInNetwork: "no" } as const;
  it("protects patients from out-of-network anesthesia at an in-network hospital, form or no form", () => {
    const bill = doctorBill([line({ code: "00142", amountCents: 240000 })], { amountDueCents: 240000 });
    const [f] = run(nsa02, [bill], base);
    expect(f!.confidence).toBe("your_rights");
    expect(f!.why).toContain("anesthesia");
    expect(f!.why).toContain("even if you signed a form");
    expect(f!.evidence[0]!.lineIds).toHaveLength(1);
  });

  it("mentions the consent form for other kinds of care, and the EOB share when known", () => {
    const bill = doctorBill([line({ code: "27447", amountCents: 500000 })], { amountDueCents: 500000 });
    const eob = eobDoc({ totals: { patientResponsibilityCents: 100000 } });
    const [f] = run(nsa02, [bill, eob], { ...base, providerInNetwork: undefined });
    expect(f!.why).toContain("notice and consent form");
    expect(f!.summary).toContain("If this provider is outside");
    expect(f!.impactOtherCents).toBe(400000);
  });

  it("doesn't apply to emergencies, out-of-network facilities, hospital bills or in-network doctors", () => {
    const bill = doctorBill([line({ code: "00142" })], { amountDueCents: 10000 });
    expect(run(nsa02, [bill], { ...base, emergency: "yes" })).toEqual([]);
    expect(run(nsa02, [bill], { ...base, facilityInNetwork: "no" })).toEqual([]);
    expect(run(nsa02, [bill], { ...base, providerInNetwork: "yes" })).toEqual([]);
    expect(run(nsa02, [hospitalBill(10000)], base)).toEqual([]);
    expect(run(nsa02, [doctorBill([line({ code: "00142" })], { amountDueCents: 0 })], base)).toEqual([]);
  });
});

describe("NSA-03", () => {
  it("covers out-of-network air ambulance bills", () => {
    const bill = doctorBill([line({ code: "A0431", amountCents: 4_500_000 }), line({ code: "A0436", amountCents: 300_000 })], { amountDueCents: 4_800_000 });
    const [f] = run(nsa03, [bill], { coverage: "employer_or_marketplace", providerInNetwork: "no" });
    expect(f!.confidence).toBe("your_rights");
    expect(f!.summary).toContain("The company is outside your plan's network");
    const [unknown] = run(nsa03, [bill, eobDoc({ totals: { patientResponsibilityCents: 50_000 } })], { coverage: "employer_or_marketplace" });
    expect(unknown!.summary).toContain("Even if the company is outside");
    expect(unknown!.impactOtherCents).toBe(4_750_000);
  });

  it("doesn't cover ground rides, in-network companies or other coverage", () => {
    const ground = doctorBill([line({ code: "A0429" })], { amountDueCents: 10000 });
    const air = doctorBill([line({ code: "A0430" })], { amountDueCents: 10000 });
    expect(run(nsa03, [ground], { coverage: "employer_or_marketplace" })).toEqual([]);
    expect(run(nsa03, [air], { coverage: "employer_or_marketplace", providerInNetwork: "yes" })).toEqual([]);
    expect(run(nsa03, [air], { coverage: "medicaid" })).toEqual([]);
    expect(run(nsa03, [doctorBill([line({ code: "A0430" })], { amountDueCents: 0 })], { coverage: "employer_or_marketplace" })).toEqual([]);
  });
});

describe("AMB-01", () => {
  const ride = () => doctorBill([line({ code: "A0429", amountCents: 120000 }), line({ code: "A0425", amountCents: 30000 })], { amountDueCents: 150000 });
  it("points insured people to their state's ground ambulance protection", () => {
    const [f] = run(amb01, [ride()], { coverage: "employer_or_marketplace" }, data({ state: { code: "OH", data: stateData() } }));
    expect(f!.confidence).toBe("your_rights");
    expect(f!.summary).toContain("Ohio has its own protections");
    expect(f!.sources.some((s) => s.url.includes("legislature.example.gov"))).toBe(true);
  });

  it("says what we know when the state doesn't protect people or we couldn't confirm it", () => {
    const no = stateData();
    no.surpriseBilling.groundAmbulance = { protected: "no", summary: "No state law.", citations: [] };
    expect(run(amb01, [ride()], {}, data({ state: { code: "OH", data: no } }))[0]!.summary).toContain("We didn't find a Ohio law");
    const unknown = stateData();
    unknown.surpriseBilling.groundAmbulance = { protected: "unknown", summary: "We couldn't confirm.", citations: [] };
    const [f] = run(amb01, [ride()], {}, data({ state: { code: "OH", data: unknown } }));
    expect(f!.summary).toContain("We couldn't confirm whether Ohio");
    expect(f!.confidence).toBe("good_to_know");
    expect(run(amb01, [ride()])[0]!.summary).toContain("Check whether your state");
  });

  it("leaves air ambulance bills to NSA-03 and ignores other bills", () => {
    expect(run(amb01, [doctorBill([line({ code: "A0431" }), line({ code: "A0425" })])])).toEqual([]);
    expect(run(amb01, [doctorBill([line({ code: "99213" })])])).toEqual([]);
  });
});

describe("GFE-01", () => {
  it("flags a self-pay bill at least $400 over the estimate, with the 120-day deadline", () => {
    const bill = doctorBill([line({ code: "27447", amountCents: 140000 })], { chargesCents: 140000, amountDueCents: 140000 });
    const [f] = run(gfe01, [bill], { coverage: "none", goodFaithEstimateCents: 100000, firstBillDate: "2026-11-25" });
    expect(f).toMatchObject({ confidence: "your_rights", impactOtherCents: 40000 });
    expect(f!.deadline).toMatchObject({ date: "2027-03-25" });
    expect(f!.summary).not.toContain("may have ended");
  });

  it("uses the bill date when it must, and says when the window may have closed", () => {
    const bill = doctorBill([line({ amountCents: 200000 })], { chargesCents: 200000 });
    const [f] = run(gfe01, [bill], { coverage: "none", goodFaithEstimateCents: 100000 }, data(), "2027-06-01");
    expect(f!.confidenceReason).toContain("We used the date on this bill");
    expect(f!.summary).toContain("may have ended on March 20, 2027");
  });

  it("reads the estimate from a Good Faith Estimate document from the same provider", () => {
    const bill = doctorBill([line({ amountCents: 200000 })], { chargesCents: 200000 });
    const gfe = doc([], { id: "g1", kind: "good_faith_estimate", header: { provider: "Maple Ridge Physicians Group", totals: { chargesCents: 120000 } } });
    expect(run(gfe01, [bill, gfe], { coverage: "none" })[0]!.impactOtherCents).toBe(80000);
    const gfeLines = doc([line({ amountCents: 50000 })], { id: "g2", kind: "good_faith_estimate", header: { totals: {} } });
    expect(run(gfe01, [bill, gfeLines], { coverage: "none" })[0]!.impactOtherCents).toBe(150000);
  });

  it("needs $400 or more, an estimate, and no insurance", () => {
    const bill = doctorBill([line({ amountCents: 139999 })], { chargesCents: 139999 });
    expect(run(gfe01, [bill], { coverage: "none", goodFaithEstimateCents: 100000 })).toEqual([]);
    expect(run(gfe01, [bill], { coverage: "none" })).toEqual([]);
    expect(run(gfe01, [bill], { coverage: "employer_or_marketplace", goodFaithEstimateCents: 1 })).toEqual([]);
  });
});

describe("GFE-02", () => {
  it("asks about a missing estimate for scheduled self-pay care", () => {
    const [f] = run(gfe02, [doctorBill([line()])], { coverage: "none", gotGoodFaithEstimate: "no", scheduledAhead: "yes" });
    expect(f!.confidence).toBe("worth_asking");
    expect(f!.why).toContain("1-800-985-3059");
  });

  it("doesn't apply to emergencies, people who got an estimate, or paid bills", () => {
    const a = { coverage: "none", gotGoodFaithEstimate: "no", scheduledAhead: "yes" } as const;
    expect(run(gfe02, [doctorBill([line()])], { ...a, emergency: "yes" })).toEqual([]);
    expect(run(gfe02, [doctorBill([line()])], { ...a, gotGoodFaithEstimate: "yes" })).toEqual([]);
    expect(run(gfe02, [doctorBill([line()], { amountDueCents: 0 })], a)).toEqual([]);
  });
});

describe("MCD-01 and MCR-02", () => {
  it("counts the balance billed to someone on Medicaid as a likely mistake", () => {
    const [f] = run(mcd01, [hospitalBill(30000)], { coverage: "medicaid" });
    expect(f).toMatchObject({ confidence: "likely_mistake", impactOtherCents: 30000, impactScope: "d1:balance" });
    expect(run(mcd01, [hospitalBill(30000)], { coverage: "dual" })).toHaveLength(1);
    expect(run(mcd01, [hospitalBill(0)], { coverage: "medicaid" })).toEqual([]);
    expect(run(mcd01, [hospitalBill(30000)], { coverage: "employer_or_marketplace" })).toEqual([]);
  });

  it("counts cost sharing billed to a QMB as a likely mistake", () => {
    const [f] = run(mcr02, [hospitalBill(12000)], { coverage: "original_medicare", qmb: "yes" });
    expect(f).toMatchObject({ confidence: "likely_mistake", impactOtherCents: 12000 });
    expect(run(mcr02, [hospitalBill(12000)], { coverage: "medicare_advantage", qmb: "not_sure" })).toEqual([]);
    expect(run(mcr02, [hospitalBill(12000)], { coverage: "medicaid", qmb: "yes" })).toEqual([]);
    expect(run(mcr02, [hospitalBill(0)], { coverage: "dual", qmb: "yes" })).toEqual([]);
  });
});

describe("MCR-01", () => {
  const price = (local: boolean, source = "pfs") => data({ medicarePrice: () => ({ cents: 10000, basis: "fee", source, local }) });
  it("flags charges over the limiting charge for Original Medicare", () => {
    const l = line({ code: "99214", amountCents: 20000 });
    const [f] = run(mcr01, [doctorBill([l])], { coverage: "original_medicare", zip: "43210" }, price(true));
    const limit = Math.round(10000 * LIMITING_CHARGE_FACTOR);
    expect(limit).toBe(10925);
    expect(f).toMatchObject({ confidence: "likely_mistake", impactByLine: { [l.id]: 20000 - limit } });
    expect(f!.summary).toContain("in your area");
  });

  it("is worth asking with national prices, and uses per-line balances", () => {
    const l = line({ code: "99214", amountCents: 20000, patientBalanceCents: 15000 });
    const [f] = run(mcr01, [doctorBill([l], { insurancePaymentsCents: -5000 })], { coverage: "original_medicare" }, price(false));
    expect(f).toMatchObject({ confidence: "worth_asking", impactByLine: { [l.id]: 15000 - 10925 } });
    expect(run(mcr01, [doctorBill([line({ code: "99214", amountCents: 20000 }), line({ code: "99215", amountCents: 30000 })])], { coverage: "original_medicare" }, price(true))[0]!.title).toBe(
      "2 charges are above Medicare's limit",
    );
  });

  it("skips lines without a fee schedule price, already-paid lines, hospital bills and other coverage", () => {
    const l = line({ code: "80053", amountCents: 20000 });
    expect(run(mcr01, [doctorBill([l])], { coverage: "original_medicare" }, price(true, "clfs"))).toEqual([]);
    expect(run(mcr01, [doctorBill([line({ amountCents: 20000 })], { insurancePaymentsCents: -100 })], { coverage: "original_medicare" }, price(true))).toEqual([]);
    expect(run(mcr01, [doctorBill([line({ amountCents: 10900 })])], { coverage: "original_medicare" }, price(true))).toEqual([]);
    expect(run(mcr01, [hospitalBill(50000)], { coverage: "original_medicare" }, price(true))).toEqual([]);
    expect(run(mcr01, [doctorBill([line({ amountCents: 20000 })])], { coverage: "medicare_advantage" }, price(true))).toEqual([]);
    expect(run(mcr01, [doctorBill([line({ amountCents: 20000 })])], { coverage: "original_medicare" })).toEqual([]);
  });
});

describe("DENIAL-01", () => {
  it("gives the appeal deadline for each kind of coverage", () => {
    expect(appealPlan("employer_or_marketplace").deadline!("2026-12-01").date).toBe("2027-05-30");
    expect(appealPlan("original_medicare").deadline!("2026-12-01").date).toBe("2027-04-05");
    expect(appealPlan("medicare_advantage").deadline!("2026-12-01").date).toBe("2027-02-04");
    expect(appealPlan("medicaid").deadline!("2026-12-01").date).toBe("2027-01-30");
    expect(appealPlan("other").deadline).toBeUndefined();
  });

  it("uses the denial date the person gave, or the denied EOB's date", () => {
    const [f] = run(denial01, [hospitalBill(100)], { coverage: "employer_or_marketplace", claimDenied: "yes", denialDate: "2026-12-01" });
    expect(f!.deadline!.date).toBe("2027-05-30");
    expect(f!.sources.length).toBe(2);
    const denied = eobDoc({ denied: true, statementDate: "2026-12-10" });
    expect(run(denial01, [denied], { coverage: "medicare_advantage" })[0]!.deadline!.date).toBe("2027-02-13");
    const [noDate] = run(denial01, [hospitalBill(100)], { coverage: "dual", claimDenied: "yes" });
    expect(noDate!.deadline).toBeUndefined();
    expect(noDate!.confidenceReason).toContain("Add the date");
  });

  it("needs coverage and a denial", () => {
    expect(run(denial01, [hospitalBill(100)], { coverage: "none", claimDenied: "yes" })).toEqual([]);
    expect(run(denial01, [hospitalBill(100)], { coverage: "medicaid", claimDenied: "no" })).toEqual([]);
  });
});

describe("financial assistance rules", () => {
  const withHospital = (p: Partial<RuleData> = {}) => data({ hospital: NONPROFIT, poverty: POVERTY, state: { code: "OH", data: stateData() }, ...p });
  const income = (percent: number, size = 4) => ({ householdSize: size, annualIncomeCents: Math.round(povertyGuideline(POVERTY, size)! * percent) });

  it("FAP-01 compares income with the poverty guidelines at a nonprofit hospital", () => {
    const [f] = run(fap01, [hospitalBill(80000)], { ...income(150), coverage: "employer_or_marketplace" }, withHospital());
    expect(f!.summary).toContain("about 150% of the federal poverty level");
    expect(f!.summary).toContain("$33,000 a year for a household of 4 in 2026");
    expect(f!.why).not.toContain("Medicaid");
    const [uninsured] = run(fap01, [hospitalBill(80000)], { ...income(120), coverage: "none" }, withHospital());
    expect(uninsured!.why).toContain("January 1, 2027");
    expect(uninsured!.sources.length).toBe(5);
  });

  it("FAP-01 needs a nonprofit hospital, income and a hospital bill", () => {
    expect(run(fap01, [hospitalBill(80000)], income(150), withHospital({ hospital: { ...NONPROFIT, ownership: "prop" } }))).toEqual([]);
    expect(run(fap01, [hospitalBill(80000)], {}, withHospital())).toEqual([]);
    expect(run(fap01, [doctorBill([line({ code: "99213" })], { amountDueCents: 100 })], income(150), withHospital())).toEqual([]);
  });

  it("FAP-02 gives the 240-day window, or suggests asking when the hospital is unknown", () => {
    const [f] = run(fap02, [hospitalBill(80000)], {}, withHospital());
    expect(f!.deadline).toMatchObject({ date: "2027-07-18" });
    expect(f!.confidenceReason).toContain("We used the date on this bill");
    expect(run(fap02, [hospitalBill(80000)], { firstBillDate: "2026-11-01" }, withHospital())[0]!.deadline!.date).toBe("2027-06-29");
    const [ask] = run(fap02, [hospitalBill(80000)], {}, data());
    expect(ask!.confidence).toBe("good_to_know");
    expect(run(fap02, [hospitalBill(80000)], {}, data({ hospital: { ...NONPROFIT, ownership: "gov" } }))).toEqual([]);
    expect(run(fap02, [hospitalBill(0)], {}, withHospital())).toEqual([]);
    expect(run(fap02, [doc([line({ revenueCode: "0450", amountCents: 100 })], { header: { totals: { amountDueCents: 100 } } })], {}, withHospital())[0]!.deadline).toBeUndefined();
  });

  it("FAP-03 suggests presumptive eligibility for Medicaid, low income or an earlier approval", () => {
    expect(run(fap03, [hospitalBill(80000)], { coverage: "medicaid" }, withHospital())).toHaveLength(1);
    expect(run(fap03, [hospitalBill(80000)], income(150), withHospital())).toHaveLength(1);
    expect(run(fap03, [hospitalBill(80000)], { assistance: "approved" }, withHospital())[0]!.summary).toContain("approved for financial help before");
    expect(run(fap03, [hospitalBill(80000)], income(450), withHospital())).toEqual([]);
    expect(run(fap03, [hospitalBill(80000)], { coverage: "medicaid" }, data())).toEqual([]);
    expect(run(fap03, [hospitalBill(0)], { coverage: "medicaid" }, withHospital())).toEqual([]);
  });

  it("FAP-04 explains the state charity care law and where the person's income falls", () => {
    expect(run(fap04, [hospitalBill(80000)], income(150), withHospital())[0]!.summary).toContain("within the state's limit for free care (200%)");
    expect(run(fap04, [hospitalBill(80000)], income(300), withHospital())[0]!.summary).toContain("discounted care (400%)");
    expect(run(fap04, [hospitalBill(80000)], income(500), withHospital())[0]!.summary).toContain("above the state's limits");
    const [plain] = run(fap04, [hospitalBill(80000)], {}, withHospital());
    expect(plain!.why).toContain("It applies to: All licensed hospitals.");
    const none = stateData();
    none.charityCare = { ...none.charityCare, stateLaw: "no", citations: [] };
    expect(run(fap04, [hospitalBill(80000)], {}, withHospital({ state: { code: "OH", data: none } }))).toEqual([]);
    expect(run(fap04, [hospitalBill(0)], {}, withHospital())).toEqual([]);
  });

  it("AGB-01 flags full charges for someone approved for assistance", () => {
    const [f] = run(agb01, [hospitalBill(80000)], { assistance: "approved" }, withHospital());
    expect(f!.confidence).toBe("likely_mistake");
    expect(run(agb01, [hospitalBill(80000, {}, { totals: { chargesCents: 80000, adjustmentsCents: -20000, amountDueCents: 60000 } })], { assistance: "approved" }, withHospital())).toEqual([]);
    expect(run(agb01, [hospitalBill(80000, {}, { totals: { chargesCents: 80000, amountDueCents: 30000 } })], { assistance: "approved" }, withHospital())).toEqual([]);
    expect(run(agb01, [hospitalBill(80000)], { assistance: "pending" }, withHospital())).toEqual([]);
  });

  it("ECA-01 flags credit reporting less than 120 days after the first bill", () => {
    const [f] = run(eca01, [hospitalBill(80000)], { onCreditReport: "yes", firstBillDate: "2026-11-01" }, withHospital());
    expect(f!.why).toContain("March 1, 2027");
    expect(run(eca01, [hospitalBill(80000)], { onCreditReport: "yes", firstBillDate: "2026-06-01" }, withHospital())).toEqual([]);
    expect(run(eca01, [hospitalBill(80000)], { onCreditReport: "yes" }, withHospital())).toEqual([]);
    expect(run(eca01, [hospitalBill(80000)], { onCreditReport: "no", firstBillDate: "2026-11-01" }, withHospital())).toEqual([]);
  });

  it("ECA-02 says collections should pause while an application is pending", () => {
    expect(run(eca02, [hospitalBill(80000)], { assistance: "pending", inCollections: "yes" }, withHospital())[0]!.summary).toContain("with a collection agency");
    expect(run(eca02, [hospitalBill(80000)], { assistance: "pending", onCreditReport: "yes" }, withHospital())[0]!.summary).toContain("on your credit report");
    expect(run(eca02, [hospitalBill(80000)], { assistance: "pending" }, withHospital())).toEqual([]);
    expect(run(eca02, [hospitalBill(80000)], { assistance: "approved", inCollections: "yes" }, withHospital())).toEqual([]);
  });
});

describe("PRICE-02", () => {
  it("compares charges with cash prices the person entered", () => {
    const a = line({ code: "74177", amountCents: 300000 });
    const b = line({ code: "80053", amountCents: 20000 });
    const [f] = run(price02, [doctorBill([a, b])], { cashPrices: { [a.id]: 90000, [b.id]: 25000 } });
    expect(f).toMatchObject({ confidence: "worth_asking", impactByLine: { [a.id]: 210000 } });
    expect(f!.title).toBe("A charge is above the hospital's posted cash price");
    expect(run(price02, [doctorBill([a, b])], { cashPrices: { [a.id]: 1000, [b.id]: 1000 } })[0]!.title).toBe("2 charges are above the hospital's posted cash price");
    expect(run(price02, [doctorBill([a])], {})).toEqual([]);
    expect(run(price02, [doctorBill([a])], { cashPrices: { [a.id]: 299950 } })).toEqual([]);
  });
});

describe("FAC-01", () => {
  const ohio = data({ state: { code: "OH", data: stateData() } });
  it("asks about facility fees where the state limits them", () => {
    const fee = line({ code: "G0463", amountCents: 35000 });
    const [f] = run(fac01, [doctorBill([fee, line({ code: "99213" })])], {}, ohio);
    expect(f).toMatchObject({ confidence: "worth_asking", impactByLine: { [fee.id]: 35000 } });
    expect(f!.summary).toContain("a facility fee");
    const two = run(fac01, [doctorBill([line({ revenueCode: "0510" }), line({ description: "Facility fee" })])], {}, ohio);
    expect(two[0]!.summary).toContain("2 facility fees totaling $200.00");
  });

  it("stays quiet without a state limit or a facility fee", () => {
    const none = stateData();
    none.facilityFees = { status: "none", summary: "No law.", citations: [] };
    expect(run(fac01, [doctorBill([line({ code: "G0463" })])], {}, data({ state: { code: "OH", data: none } }))).toEqual([]);
    expect(run(fac01, [doctorBill([line({ code: "99213" })])], {}, ohio)).toEqual([]);
    expect(run(fac01, [doctorBill([line({ code: "G0463" })])])).toEqual([]);
  });
});

describe("CR-01", () => {
  it("lists the reasons medical debt may not belong on a credit report", () => {
    const [small] = run(cr01, [hospitalBill(30000)], { onCreditReport: "yes" });
    expect(small!.confidence).toBe("your_rights");
    expect(small!.summary).toContain("under $500");
    expect(small!.summary).toContain("less than a year ago");
    const paid = run(cr01, [hospitalBill(0)], { onCreditReport: "yes" }, data(), "2028-06-01");
    expect(paid[0]!.summary).toContain("nothing left to pay");
    const state = run(cr01, [hospitalBill(90000)], { onCreditReport: "yes" }, data({ state: { code: "OH", data: stateData() } }), "2028-06-01");
    expect(state[0]!.summary).toContain("Ohio law bans");
    expect(state[0]!.why).toContain("courts will decide");
    expect(state[0]!.sources.some((src) => src.url.includes("2025-19671"))).toBe(true);
    expect(small!.why).not.toContain("courts will decide");
  });

  it("gives general information when no special rule applies, and needs a report", () => {
    const [f] = run(cr01, [hospitalBill(90000)], { onCreditReport: "yes" }, data(), "2028-06-01");
    expect(f!.confidence).toBe("good_to_know");
    expect(run(cr01, [hospitalBill(90000)], { onCreditReport: "no" })).toEqual([]);
    expect(run(cr01, [], { onCreditReport: "yes" })).toEqual([]);
    expect(run(cr01, [doc([line()])], { onCreditReport: "yes" }, data(), "2028-06-01")[0]!.confidence).toBe("good_to_know");
  });
});

describe("INT-01", () => {
  const bill = () => doctorBill([line({ code: "99213" }), line({ description: "Late fee", amountCents: 2500 })]);
  it("asks about interest where the state caps it", () => {
    const [f] = run(int01, [bill()], {}, data({ state: { code: "OH", data: stateData() } }));
    expect(f).toMatchObject({ confidence: "worth_asking", impactByLine: {} });
    expect(f!.summary).toContain("capped at 3%");
  });

  it("counts the fees when the state allows no interest, and explains when there's no cap", () => {
    const zero = stateData();
    zero.medicalDebt.interestCap = { status: "capped", maxAnnualPercent: 0, summary: "No interest is allowed on medical debt.", citations: cite };
    const b = bill();
    expect(run(int01, [b], {}, data({ state: { code: "OH", data: zero } }))[0]!.impactByLine).toEqual({ [b.lines[1]!.id]: 2500 });
    const none = stateData();
    none.medicalDebt.interestCap = { status: "none", maxAnnualPercent: null, summary: "No cap found.", citations: [] };
    expect(run(int01, [bill()], {}, data({ state: { code: "OH", data: none } }))[0]!.summary).toContain("We didn't find a Ohio law");
    expect(run(int01, [bill()])[0]!.summary).toContain("We don't know your state's limits");
    expect(run(int01, [doctorBill([line()])])).toEqual([]);
  });
});

describe("SOL-01", () => {
  const ohio = data({ state: { code: "OH", data: stateData() } });
  it("notes debts that may be past the time limit to sue", () => {
    const [f] = run(sol01, [hospitalBill(90000)], { inCollections: "yes", lastPaymentDate: "2019-01-15" }, ohio);
    expect(f!.summary).toContain("6 years to sue on written contracts");
    expect(f!.summary).toContain("January 15, 2025");
    const fromBill = run(sol01, [hospitalBill(90000)], { onCreditReport: "yes" }, ohio, "2033-01-01");
    expect(fromBill[0]!.summary).toContain("the date on this bill");
  });

  it("stays quiet within the time limit, without state data or collections", () => {
    expect(run(sol01, [hospitalBill(90000)], { inCollections: "yes", lastPaymentDate: "2024-01-15" }, ohio)).toEqual([]);
    expect(run(sol01, [hospitalBill(90000)], { inCollections: "yes", lastPaymentDate: "2010-01-15" })).toEqual([]);
    expect(run(sol01, [hospitalBill(90000)], { lastPaymentDate: "2010-01-15" }, ohio)).toEqual([]);
    expect(run(sol01, [doc([line()])], { inCollections: "yes" }, ohio)).toEqual([]);
  });
});

describe("savings", () => {
  const finding = (p: Partial<Finding>): Finding => ({
    id: Math.random().toString(),
    ruleId: "X",
    ruleVersion: "1",
    dataVersions: [],
    title: "",
    summary: "",
    why: "",
    confidence: "likely_mistake",
    confidenceReason: "",
    evidence: [],
    impactByLine: {},
    impactOtherCents: 0,
    impactExplanation: "",
    sources: [],
    nextSteps: [],
    ...p,
  });

  it("counts findings about the same balance once, at the largest amount", () => {
    const bill = hospitalBill(200000);
    const s = summarize(
      [
        finding({ impactOtherCents: 30000, impactScope: "d1:balance" }),
        finding({ impactOtherCents: 50000, impactScope: "d1:balance" }),
        finding({ confidence: "worth_asking", impactOtherCents: 70000, impactScope: "d1:balance" }),
        finding({ confidence: "worth_asking", impactOtherCents: 1000 }),
      ],
      [bill],
    );
    expect(s).toMatchObject({ likelyCents: 50000, worthAskingCents: 1000, capped: false });
  });

  it("never claims more than the bills ask for plus what was paid", () => {
    const bill = hospitalBill(20000, {}, { totals: { chargesCents: 90000, patientPaymentsCents: -5000, amountDueCents: 20000 } });
    expect(savingsCap([bill])).toBe(25000);
    const s = summarize([finding({ impactOtherCents: 40000 }), finding({ confidence: "worth_asking", impactOtherCents: 9000 })], [bill]);
    expect(s).toMatchObject({ likelyCents: 25000, worthAskingCents: 0, capped: true });
    const t = summarize([finding({ impactOtherCents: 20000 }), finding({ confidence: "worth_asking", impactOtherCents: 9000 })], [bill]);
    expect(t).toMatchObject({ likelyCents: 20000, worthAskingCents: 5000, capped: true });
    expect(savingsCap([doc([line()])])).toBeUndefined();
    expect(savingsCap([])).toBeUndefined();
  });
});

describe("state, hospital and poverty data", () => {
  const rows: HospitalRow[] = [
    ["360001", "Cedarbrook Medical Center", "Springfield", "43210", "np", "Acute Care Hospitals", 1],
    ["360002", "Maple Surgical Hospital", "Dayton", "45402", "weird", "Acute Care Hospitals", 0],
  ];
  const files: Record<string, unknown> = {
    "/data/manifest.json": {
      generated: "2026-12-28",
      datasets: {
        pfs: { version: "t", path: "/data/pfs/t/", available: { "": ["zip-state"] } },
        states: { version: "s1", path: "/data/states/s1/", available: { "": ["OH"] } },
        hospitals: { version: "h", path: "/data/hospitals/h/", available: { "": ["OH"] } },
        poverty: { version: "2026", path: "/data/poverty/", available: { "": ["2026"] } },
      },
    },
    "/data/pfs/t/zip-state.json": { zip3: { "432": "OH", "452": "OH" }, zip5: { "43299": "WV" } },
    "/data/states/s1/OH.json": stateData(),
    "/data/hospitals/h/OH.json": rows,
    "/data/poverty/2026.json": POVERTY,
  };
  const fetcher: Fetcher = async (p) => files[p] ?? null;

  it("finds a ZIP code's state and lists a state's hospitals", async () => {
    expect(await stateForZip("43210", fetcher)).toBe("OH");
    expect(await stateForZip("43299", fetcher)).toBe("WV");
    expect(await stateForZip("99999", fetcher)).toBeUndefined();
    expect(await stateForZip("4321", fetcher)).toBeUndefined();
    const list = await loadHospitalList("OH", fetcher);
    expect(list.map((h) => [h.name, h.ownership, h.emergency])).toEqual([
      ["Cedarbrook Medical Center", "np", true],
      ["Maple Surgical Hospital", "other", false],
    ]);
    expect(await loadHospitalList("TX", fetcher)).toEqual([]);
    expect(await loadHospitalList("ohio", fetcher)).toEqual([]);
  });

  it("loads the state rights, the chosen hospital and the poverty guidelines for a case", async () => {
    const d = await loadRuleData(
      { documents: [hospitalBill(100)], answers: { zip: "43210", hospital: { ccn: "360001", state: "OH" }, householdSize: 3 } },
      fetcher,
    );
    expect(d.state).toMatchObject({ code: "OH", data: { name: "Ohio" } });
    expect(d.hospital).toMatchObject({ name: "Cedarbrook Medical Center", ownership: "np", state: "OH" });
    expect(d.poverty?.year).toBe(2026);
    const none = await loadRuleData({ documents: [hospitalBill(100)], answers: { zip: "43299" } }, fetcher);
    expect(none.state).toEqual({ code: "WV", data: null });
    expect(none.hospital).toBeUndefined();
    expect(none.poverty).toBeUndefined();
  });
});

describe("finding text", () => {
  it("reads at an 8th-grade level or below for each rule", () => {
    const byRule = new Map<string, string[]>();
    for (const f of produced) byRule.set(f.ruleId, [...(byRule.get(f.ruleId) ?? []), `${f.title}.`, f.summary, f.why]);
    expect(byRule.size).toBeGreaterThan(15);
    const grades = [...byRule].map(([rule, texts]) => [rule, fleschKincaidGrade([...new Set(texts)].join("\n"))] as const);
    for (const [rule, grade] of grades) expect(grade, rule).toBeLessThanOrEqual(8);
  });
});
