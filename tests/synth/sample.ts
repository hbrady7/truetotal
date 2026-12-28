/**
 * Builds the sample bill people can try on the site: a made-up emergency room
 * visit with a few problems the checker should find. Writes
 * public/samples/sample-bill.pdf and tests/fixtures/sample-bill.truth.json.
 *
 *   npm run sample
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { renderBill, type Style } from "./render";
import type { Scenario, TruthLine } from "./scenario";

const DATE = "2026-10-14";

function line(revenueCode: string, code: string | undefined, description: string, units: number, unitPriceCents: number): TruthLine {
  return {
    date: DATE,
    revenueCode,
    code,
    codeType: code ? (/^\d/.test(code) ? "cpt" : "hcpcs") : undefined,
    modifiers: [],
    description,
    units,
    unitPriceCents,
    amountCents: units * unitPriceCents,
    kind: "charge",
    category: "er",
  };
}

export function sampleScenario(): Scenario {
  const lines: TruthLine[] = [
    line("0250", undefined, "ONDANSETRON 4MG ODT", 1, 3850),
    line("0270", undefined, "IV START KIT", 1, 6500),
    line("0300", "36415", "VENIPUNCTURE", 1, 4500),
    line("0301", "80053", "COMPREHENSIVE METABOLIC PNL", 1, 41200),
    line("0305", "85025", "CBC W AUTO DIFF", 1, 18600),
    line("0305", "85025", "CBC W AUTO DIFF", 1, 18600),
    line("0324", "71046", "XR CHEST 2 VIEWS", 1, 42500),
    line("0450", "99284", "ER VISIT LEVEL 4", 1, 184000),
    line("0450", "96374", "IV PUSH INITIAL", 2, 35600),
    line("0636", "J2405", "ONDANSETRON INJ 1MG", 4, 1125),
    line("0636", "J1885", "KETOROLAC INJ 15MG", 2, 1900),
    line("0730", "93005", "EKG TRACING ONLY", 1, 19000),
  ];
  const charges = lines.reduce((sum, l) => sum + l.amountCents, 0);
  return {
    id: "sample-bill",
    seed: 20261014,
    encounter: "er_visit",
    provider: { name: "Example Hospital", address: ["100 Sample Street", "Anytown, OH 45000"], phone: "(555) 555-0100" },
    patient: { name: "Sample Patient", address: ["1 Example Lane", "Anytown, OH 45000"], dob: "1980-01-01" },
    accountNumber: "SAMPLE123456",
    statementDate: "2026-11-02",
    dueDate: "2026-12-02",
    serviceFrom: DATE,
    serviceTo: DATE,
    lines,
    totals: { chargesCents: charges, insurancePaymentsCents: 0, adjustmentsCents: 0, patientPaymentsCents: 0, amountDueCents: charges },
    seededErrors: [
      { rule: "DUP-01", lineIndexes: [5], note: "The blood count (85025) is listed twice on the same day." },
      { rule: "UNITS-01", lineIndexes: [8], note: "The first IV push (96374) is billed twice; only one first push fits a visit." },
    ],
  };
}

const style: Style = {
  layout: "hospital_itemized",
  font: "Helvetica",
  fontSize: 9,
  dateFormat: "MM/DD/YYYY",
  moneyFormat: "plain",
  negativeStyle: "parens",
  dateOncePerDay: false,
  showUnitPrice: true,
  modifierStyle: "none",
  labelVariant: 0,
  columnOrder: 0,
  descriptionWidth: 170,
  summaryAt: "top",
  paymentLinesInDetail: false,
  rules: true,
  zebra: false,
  rowGap: 1.6,
  upperCase: false,
  stub: false,
  labelValueSameCell: false,
};

if (process.argv[1] && import.meta.url.endsWith("sample.ts")) {
  const { bytes, truth } = await renderBill(sampleScenario(), style, { banner: "SAMPLE BILL - made-up data for trying TrueTotal - not a real bill" });
  mkdirSync("public/samples", { recursive: true });
  writeFileSync("public/samples/sample-bill.pdf", bytes);
  writeFileSync("tests/fixtures/sample-bill.truth.json", JSON.stringify(truth, null, 2));
  console.log(`Wrote public/samples/sample-bill.pdf (${bytes.length} bytes, ${truth.lines.length} lines)`);
}
