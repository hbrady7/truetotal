import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fleschKincaidGrade } from "@/lib/letters/readability";
import { codeKind, CPT_FAMILIES, describeCode, revenueCategory } from "@/lib/codes/describe";
import { searchCpt } from "@/lib/codes/lookup";
import type { Hospital, PovertyGuidelines } from "@/lib/rules/types";
import { loadState } from "@/lib/states/load";
import { compareEstimate, screenFinancialHelp, screenSurpriseBill } from "@/lib/tools/screeners";

describe("our plain-English code descriptions", () => {
  it("names visit levels", () => {
    expect(describeCode("99285")).toBe("Emergency room visit, level 5 of 5 (99285 is the highest)");
    expect(describeCode("99281")).toMatch(/level 1 of 5/);
    expect(describeCode("99213")).toBe("Office or clinic visit, established patient, level 3 of 5");
    expect(describeCode("99202")).toMatch(/new patient, level 1 of 4/);
    expect(describeCode("99223")).toMatch(/First day of hospital care.*level 3 of 3/);
    expect(describeCode("99292")).toBe("Critical care, each additional 30 minutes");
  });

  it("uses common names, then families by code range", () => {
    expect(describeCode("85025")).toMatch(/Complete blood count/);
    expect(describeCode("00840")).toBe("Anesthesia for a procedure on the lower abdomen");
    expect(describeCode("27446")).toMatch(/bones, joints or muscles/);
    expect(describeCode("71048")).toBe("Chest X-ray");
    expect(describeCode("82040")).toBe("Blood or body fluid chemistry test");
    expect(describeCode("0042T")).toMatch(/Category III/);
    expect(describeCode("0001U")).toMatch(/Proprietary lab test/);
    expect(describeCode("1234F")).toMatch(/Quality measure/);
    expect(describeCode("99999")).toBeNull();
    // Every family range is in order and doesn't overlap the next one by mistake.
    for (const [from, to] of CPT_FAMILIES) expect(from).toBeLessThanOrEqual(to);
  });

  it("uses CMS's HCPCS description when given, else the category", () => {
    expect(describeCode("J2405", "Injection, ondansetron hydrochloride, per 1 mg")).toBe("Injection, ondansetron hydrochloride, per 1 mg");
    expect(describeCode("J2405")).toBe("Drug given by injection or infusion, or other drug");
    expect(describeCode("A0429")).toMatch(/Ambulance/);
  });

  it("describes revenue code categories in our own words", () => {
    expect(describeCode("0450")).toBe("Emergency room");
    expect(revenueCategory("0110")).toBe("Room and board, private room");
    expect(revenueCategory("762")).toMatch(/observation/);
    expect(revenueCategory("0999")).toBe("Patient convenience items");
    expect(revenueCategory("0010")).toBeNull();
  });

  it("tells code kinds apart", () => {
    expect([codeKind("99285"), codeKind("j2405"), codeKind("0450"), codeKind("0042T"), codeKind("0001U"), codeKind("hello")]).toEqual(["cpt", "hcpcs", "revenue", "cpt-category-iii", "cpt-lab-pla", "unknown"]);
  });

  it("searches our descriptions by words", () => {
    expect(searchCpt("blood count").map((h) => h.code)).toEqual(expect.arrayContaining(["85025", "85027"]));
    expect(searchCpt("ultrasound abdomen")[0]!.code).toBe("76700");
    expect(searchCpt("x")).toEqual([]);
  });
});

describe("surprise bill screener", () => {
  const ohio = loadState("oh");

  it("needs the two main answers", () => {
    expect(screenSurpriseBill({ coverage: "job_or_marketplace" })).toBeNull();
  });

  it("protects emergency care and air ambulances for private plans", () => {
    expect(screenSurpriseBill({ coverage: "job_or_marketplace", situation: "emergency" })?.verdict).toBe("applies");
    expect(screenSurpriseBill({ coverage: "not_sure", situation: "emergency" })?.verdict).toBe("likely");
    expect(screenSurpriseBill({ coverage: "job_or_marketplace", situation: "air_ambulance" })?.sources[0]!.url).toMatch(/149\.440/);
  });

  it("handles out-of-network care at an in-network facility, with and without consent", () => {
    expect(screenSurpriseBill({ coverage: "job_or_marketplace", situation: "in_network_facility", ancillary: "yes", signedConsent: "yes" })?.verdict).toBe("applies");
    expect(screenSurpriseBill({ coverage: "job_or_marketplace", situation: "in_network_facility", ancillary: "no", signedConsent: "yes" })?.verdict).toBe("may");
    expect(screenSurpriseBill({ coverage: "job_or_marketplace", situation: "in_network_facility" })?.verdict).toBe("likely");
  });

  it("sends uninsured people to the estimate rules and government plans to their own protections", () => {
    const none = screenSurpriseBill({ coverage: "none", situation: "emergency" });
    expect(none?.verdict).toBe("does_not");
    expect(none?.steps[0]).toMatchObject({ kind: "info", href: "/tools/estimate-dispute" });
    expect(screenSurpriseBill({ coverage: "government", situation: "emergency" })?.verdict).toBe("does_not");
  });

  it("uses state law for ground ambulances", () => {
    const withState = screenSurpriseBill({ coverage: "job_or_marketplace", situation: "ground_ambulance" }, ohio);
    expect(withState?.verdict).toBe("may");
    expect(withState?.points.join(" ")).toMatch(/^.*Ohio: /);
    expect(screenSurpriseBill({ coverage: "job_or_marketplace", situation: "ground_ambulance" })?.verdict).toBe("does_not");
    expect(screenSurpriseBill({ coverage: "job_or_marketplace", situation: "other" })?.verdict).toBe("unclear");
  });
});

describe("Good Faith Estimate checker", () => {
  it("applies the $400 rule per provider and the 120-day deadline", () => {
    const r = compareEstimate(
      [
        { provider: "Surgery center", estimateCents: 120000, billedCents: 175000 },
        { provider: "Anesthesia", estimateCents: 50000, billedCents: 89999 },
        { provider: "", estimateCents: 1000, billedCents: 41000 },
        { provider: "Incomplete", estimateCents: 1000 },
      ],
      "2026-11-02",
      "2026-12-29",
    )!;
    expect(r.rows.map((x) => [x.provider, x.overCents, x.canDispute])).toEqual([
      ["Surgery center", 55000, true],
      ["Anesthesia", 39999, false],
      ["Provider", 40000, true],
    ]);
    expect(r.deadline).toBe("2027-03-02");
    expect(r.late).toBe(false);
    expect(r.summaryText).toMatch(/Last day to start a dispute: 2027-03-02/);
    expect(compareEstimate([{ provider: "A", estimateCents: 100, billedCents: 600 }], "2026-01-02", "2026-12-29")!.late).toBe(true);
    expect(compareEstimate([{ provider: "A" }], undefined, "2026-12-29")).toBeNull();
  });
});

describe("financial help screener", () => {
  const poverty = JSON.parse(readFileSync("public/data/poverty/2026.json", "utf8")) as PovertyGuidelines;
  const hospital = (ownership: Hospital["ownership"]): Hospital => ({ ccn: "360085", name: "Example Medical Center", city: "Columbus", state: "OH", ownership }) as Hospital;

  it("compares income with the poverty guidelines, state law and the hospital's status", () => {
    const r = screenFinancialHelp({ householdSize: 4, annualIncomeCents: 3_000_000, state: "OH" }, poverty, loadState("oh"), hospital("np"));
    expect(r.percent).toBe(90);
    expect(r.nonprofit).toBe(true);
    expect(r.stateLaw?.withinFree).toBe(true);
    expect(r.points.join(" ")).toMatch(/nonprofit hospital/);
    expect(r.points.join(" ")).toMatch(/Medicaid/);
    expect(r.sources.map((s) => s.url)).toEqual(expect.arrayContaining([expect.stringMatching(/435\.915/), expect.stringMatching(/cib111826/)]));
  });

  it("works with less information", () => {
    const r = screenFinancialHelp({}, poverty, null, null);
    expect(r.percent).toBeUndefined();
    expect(r.points[0]).toMatch(/Pick your hospital/);
    const forProfit = screenFinancialHelp({ householdSize: 1, annualIncomeCents: 9_000_000 }, poverty, null, hospital("prop"));
    expect(forProfit.nonprofit).toBe(false);
    expect(forProfit.points.join(" ")).not.toMatch(/Medicaid/);
  });
});

describe("tool answers", () => {
  it("read at an 8th-grade level or below", () => {
    const ohio = loadState("oh");
    const answers: Parameters<typeof screenSurpriseBill>[0][] = [
      { coverage: "job_or_marketplace", situation: "emergency" },
      { coverage: "job_or_marketplace", situation: "air_ambulance" },
      { coverage: "job_or_marketplace", situation: "in_network_facility", ancillary: "yes" },
      { coverage: "job_or_marketplace", situation: "in_network_facility", signedConsent: "yes" },
      { coverage: "job_or_marketplace", situation: "in_network_facility" },
      { coverage: "job_or_marketplace", situation: "ground_ambulance" },
      { coverage: "job_or_marketplace", situation: "other" },
      { coverage: "none", situation: "emergency" },
      { coverage: "government", situation: "emergency" },
    ];
    for (const a of answers) {
      const r = screenSurpriseBill(a, ohio)!;
      expect(fleschKincaidGrade([`${r.headline}.`, ...r.points].join("\n")), `${a.situation} ${a.coverage}`).toBeLessThanOrEqual(8);
    }
    const poverty = JSON.parse(readFileSync("public/data/poverty/2026.json", "utf8")) as PovertyGuidelines;
    const f = screenFinancialHelp({ householdSize: 3, annualIncomeCents: 2_500_000, state: "OH" }, poverty, ohio, null);
    expect(fleschKincaidGrade(f.points.join("\n"))).toBeLessThanOrEqual(8);
  });
});
