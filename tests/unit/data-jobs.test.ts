import { describe, expect, it } from "vitest";
import { ownershipCode } from "../../scripts/data/hospitals.mjs";
import { parseZip5 } from "../../scripts/data/pfs.mjs";
import { parseGuidelines } from "../../scripts/data/poverty.mjs";

const table = (title: string, amounts: number[], extra: number, dollarEach: boolean) =>
  `<h3>2026 POVERTY GUIDELINES FOR ${title}</h3><table><tr><th>Persons in family/household</th><th>Poverty guideline</th></tr>${amounts
    .map((a, i) => `<tr><td>${i + 1}</td><td>${dollarEach || i === 0 ? "$" : ""}${a.toLocaleString("en-US")}</td></tr>`)
    .join("")}</table><p>For families/households with more than 8 persons, add $${extra.toLocaleString("en-US")} for each additional person.</p>`;

const AMOUNTS = {
  contiguous: [15960, 21640, 27320, 33000, 38680, 44360, 50040, 55720],
  alaska: [19950, 27050, 34150, 41250, 48350, 55450, 62550, 69650],
  hawaii: [18360, 24890, 31420, 37950, 44480, 51010, 57540, 64070],
};

function page(dollarEach: boolean) {
  return [
    table("THE 48 CONTIGUOUS STATES AND THE DISTRICT OF COLUMBIA", AMOUNTS.contiguous, 5680, dollarEach),
    table("ALASKA", AMOUNTS.alaska, 7100, dollarEach),
    table("Hawaii", AMOUNTS.hawaii, 6530, dollarEach),
  ].join("\n");
}

describe("poverty guidelines job", () => {
  it("reads ASPE's tables and the Federal Register's the same way", () => {
    const expected = {
      contiguous: { base: AMOUNTS.contiguous, perAdditional: 5680 },
      alaska: { base: AMOUNTS.alaska, perAdditional: 7100 },
      hawaii: { base: AMOUNTS.hawaii, perAdditional: 6530 },
    };
    expect(parseGuidelines(page(true), 2026)).toEqual(expected);
    expect(parseGuidelines(page(false), 2026)).toEqual(expected);
  });

  it("refuses a page for another year or with a broken table", () => {
    expect(() => parseGuidelines(page(true), 2027)).toThrow(/Table not found/);
    expect(() => parseGuidelines(page(true).replace("55,720", "5"), 2026)).toThrow(/Couldn't read/);
    expect(() => parseGuidelines(page(true).replace("$21,640", "$1,640"), 2026)).toThrow(/not increasing/);
  });
});

describe("hospitals job", () => {
  it("shortens CMS ownership types", () => {
    expect(ownershipCode("Voluntary non-profit - Church")).toBe("np");
    expect(ownershipCode("Government - Federal")).toBe("fed");
    expect(ownershipCode("Veterans Health Administration")).toBe("fed");
    expect(ownershipCode("Department of Defense")).toBe("fed");
    expect(ownershipCode("Government - Hospital District or Authority")).toBe("gov");
    expect(ownershipCode("Proprietary")).toBe("prop");
    expect(ownershipCode("Physician")).toBe("phys");
    expect(ownershipCode("Tribal")).toBe("tribal");
    expect(ownershipCode("Something new")).toBe("other");
  });
});

describe("ZIP code file", () => {
  it("maps ZIP codes to localities and states, with Kansas and Missouri split codes merged", () => {
    // State (2), ZIP code (5), Medicare contractor (5), locality (2).
    const rows = [
      "OH43210" + "15602" + "01",
      "OH43211" + "15602" + "01",
      "OH43212" + "15602" + "99",
      "EK66101" + "05740" + "01",
      "WK66401" + "05740" + "02",
      "EM63101" + "05640" + "01",
      "short",
      "OHABCDE" + "15602" + "01",
    ].map((r) => r.padEnd(20, " "));
    type Parsed = { count: number; zip3: Record<string, string>; zip5: Record<string, string>; states: { zip3: Record<string, string> } };
    const parsed = parseZip5(rows.join("\n")) as unknown as Parsed;
    expect(parsed.count).toBe(6);
    expect(parsed.zip3["432"]).toBe("1560201");
    expect(parsed.zip5["43212"]).toBe("1560299");
    expect(parsed.states.zip3).toMatchObject({ "432": "OH", "661": "KS", "664": "KS", "631": "MO" });
  });
});
