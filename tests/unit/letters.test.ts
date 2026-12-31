import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import { caseValues, type LetterCase } from "@/lib/letters/context";
import { FIELDS, isFieldKey } from "@/lib/letters/fields";
import { buildIcs, foldLine } from "@/lib/letters/ics";
import { LETTERS, letterById, MAILING_TIPS, SCRIPTS, scriptById } from "@/lib/letters/library";
import { letterPdf, renderPdf, toWinAnsi } from "@/lib/letters/pdf";
import { buildPlan } from "@/lib/letters/plan";
import { fleschKincaidGrade, proseOf, syllables } from "@/lib/letters/readability";
import { fieldsFor, placeholderFor, renderDoc } from "@/lib/letters/render";
import { reportBlocks } from "@/lib/letters/report";
import { parseTemplate, renderTemplate, TemplateError, templateVariables } from "@/lib/letters/template";
import { extractPdfText, type PdfJsLike } from "@/lib/reader/pdf";
import type { BillLine, CaseDocument } from "@/lib/model";
import { runRules } from "@/lib/rules/engine";
import type { Answers, Finding, Hospital, RuleData } from "@/lib/rules/types";

const TODAY = "2026-12-28";

describe("template language", () => {
  it("fills values and shows missing ones as placeholders", () => {
    expect(renderTemplate("Hi {{name}}, you owe {{amount}}.", { name: "Sam" }).text).toBe("Hi Sam, you owe [amount].");
    expect(renderTemplate("{{a.b}}", { a: { b: 3 } }).text).toBe("3");
    expect(renderTemplate("Dear {{x}}", {}, { placeholder: (n) => `<${n}>` })).toEqual({ text: "Dear <x>", missing: ["x"] });
  });

  it("handles if/else and loops, with outer values inside loops", () => {
    const source = "{{#if paid}}Paid{{else}}Owes {{who}}{{/if}}\n{{#each items}}{{number}}. {{label}} for {{who}}\n{{/each}}";
    expect(renderTemplate(source, { who: "Pat", items: [{ label: "A" }, { label: "B" }] }).text).toBe("Owes Pat\n1. A for Pat\n2. B for Pat");
    expect(renderTemplate(source, { paid: true, items: [] }).text).toBe("Paid");
    expect(renderTemplate("{{#each list}}{{item}} {{/each}}", { list: ["x", "y"] }).text).toBe("x y");
  });

  it("collapses the blank lines that empty blocks leave", () => {
    expect(renderTemplate("A\n\n{{#if no}}B{{/if}}\n\n\nC", {}).text).toBe("A\n\nC");
  });

  it("rejects broken templates", () => {
    expect(() => parseTemplate("{{#if a}}open")).toThrow(TemplateError);
    expect(() => parseTemplate("{{else}}")).toThrow(TemplateError);
    expect(() => parseTemplate("{{/each}}")).toThrow(TemplateError);
    expect(() => parseTemplate("{{#if a}}x{{/each}}")).toThrow(TemplateError);
    expect(() => parseTemplate("{{#if a}}x{{else}}y{{else}}z{{/if}}")).toThrow(TemplateError);
    expect(() => parseTemplate("{{}}")).toThrow(TemplateError);
    expect(() => parseTemplate("{{#each}}x{{/each}}")).toThrow(TemplateError);
  });

  it("lists the values a template reads", () => {
    expect(templateVariables("{{a}} {{#if b}}{{c}}{{else}}{{d}}{{/if}} {{#each e}}{{f}}{{/each}} {{a}}")).toEqual(["a", "b", "c", "d", "e"]);
  });
});

describe("the letter library", () => {
  it("has every letter in C.7, each with a legal basis, sources and a valid template", () => {
    const ids = LETTERS.map((l) => l.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        "itemized-bill",
        "billing-error-dispute",
        "bill-my-insurance",
        "balance-billing-dispute",
        "good-faith-estimate-dispute",
        "financial-assistance",
        "hold-collections",
        "insurance-appeal",
        "external-review",
        "debt-validation",
        "credit-report-dispute",
        "price-request",
        "records-request",
      ]),
    );
    expect(new Set(ids).size).toBe(ids.length);
    for (const doc of [...LETTERS, ...SCRIPTS]) {
      expect(() => parseTemplate(doc.body), doc.id).not.toThrow();
      expect(doc.sources.length, doc.id).toBeGreaterThan(0);
      for (const key of fieldsFor(doc)) expect(FIELDS[key].label.length).toBeGreaterThan(2);
    }
    for (const doc of LETTERS) expect(doc.basis, doc.id).toBeTruthy();
    expect(SCRIPTS.map((s) => s.id).sort()).toEqual(["billing-office", "collector", "insurer", "no-surprises-help-desk"]);
    expect(MAILING_TIPS.length).toBeGreaterThan(3);
  });

  it("has a template for every letter and script the rules link to", () => {
    const dir = path.join("src", "lib", "rules");
    const source = readdirSync(dir).map((f) => readFileSync(path.join(dir, f), "utf8")).join("\n");
    const letters = [...source.matchAll(/template: "([a-z-]+)"/g)].map((m) => m[1]!);
    const scripts = [...source.matchAll(/script: "([a-z-]+)"/g)].map((m) => m[1]!);
    expect(letters.length).toBeGreaterThan(10);
    for (const id of letters) expect(letterById(id), id).toBeDefined();
    for (const id of scripts) expect(scriptById(id), id).toBeDefined();
    expect(letterById("nope")).toBeUndefined();
  });

  it("uses each field's label as its placeholder", () => {
    expect(placeholderFor("senderName")).toBe("[Your full name]");
    expect(placeholderFor("senderPhone")).toBe("[Your phone number]");
    expect(placeholderFor("unknownThing")).toBe("[unknownThing]");
  });
});

// --- Cases that trigger every rule that links to a letter --------------------

let n = 0;
function line(p: Partial<BillLine> = {}): BillLine {
  n += 1;
  return { id: `l${n}`, docId: "d1", date: "2026-11-02", modifiers: [], description: "SERVICE", units: 1, amountCents: 10000, kind: "charge", confidence: 1, fieldConfidence: {}, flags: {}, ...p };
}

function bill(lines: BillLine[], totals: CaseDocument["header"]["totals"], extra: Partial<CaseDocument["header"]> = {}, kind: CaseDocument["kind"] = "itemized_bill"): CaseDocument {
  return {
    id: "d1",
    name: "bill.pdf",
    kind,
    source: "pdf-text",
    pageCount: 1,
    header: { provider: "Example Hospital", accountNumber: "SAMPLE123", statementDate: "2026-11-20", totals, ...extra },
    lines,
    readerVersion: "test",
    readAt: "2026-12-28T00:00:00Z",
    notes: [],
  };
}

const NONPROFIT: Hospital = { ccn: "1", name: "Example Hospital", city: "Anytown", zip: "45000", ownership: "np", type: "Acute Care Hospitals", emergency: true, state: "OH" };

function data(p: Partial<RuleData> = {}): RuleData {
  return {
    versions: {},
    mue: (code) => (code === "96374" ? { max: 1, indicator: 3, rationale: "" } : undefined),
    ncci: () => [],
    medicarePrice: (l) => (l.code === "99284" ? { cents: 30000, basis: "Medicare hospital outpatient rate (national)", source: "opps" } : undefined),
    ...p,
  };
}

type Scenario = { name: string; docs: CaseDocument[]; answers: Answers; data?: RuleData };

const er = () => [
  line({ code: "99284", revenueCode: "0450", description: "ER VISIT LEVEL 4", amountCents: 184000 }),
  line({ code: "85025", revenueCode: "0305", description: "CBC W AUTO DIFF", amountCents: 18600 }),
  line({ code: "85025", revenueCode: "0305", description: "CBC W AUTO DIFF", amountCents: 18600 }),
  line({ code: "96374", revenueCode: "0450", description: "IV PUSH INITIAL", units: 2, amountCents: 71200 }),
];
const erTotal = 184000 + 18600 + 18600 + 71200;

const SCENARIOS: Scenario[] = [
  { name: "billing errors at a nonprofit hospital", docs: [bill(er(), { chargesCents: erTotal, amountDueCents: erTotal })], answers: { firstBillDate: "2026-11-20", hospital: { ccn: "1", state: "OH" } }, data: data({ hospital: NONPROFIT }) },
  {
    name: "emergency care out of network, with an EOB",
    docs: [
      bill(er(), { chargesCents: erTotal, insurancePaymentsCents: -50000, amountDueCents: erTotal - 50000 }, { mentionsInsurance: true }),
      { ...bill([], {}), id: "e1", kind: "eob", name: "eob.pdf", eob: { networkStatus: "out", providerName: "Example Hospital", insurerName: "Example Health Plan", claimNumber: "CLM123456", lines: [], totals: { patientResponsibilityCents: 25000 } } },
    ],
    answers: { coverage: "employer_or_marketplace", emergency: "yes" },
  },
  { name: "Medicaid", docs: [bill(er(), { chargesCents: erTotal, amountDueCents: erTotal })], answers: { coverage: "medicaid" } },
  { name: "Good Faith Estimate", docs: [bill(er(), { chargesCents: erTotal, amountDueCents: erTotal })], answers: { coverage: "none", goodFaithEstimateCents: 150000, firstBillDate: "2026-11-25" } },
  { name: "denied claim", docs: [bill(er(), { chargesCents: erTotal, amountDueCents: erTotal }, { mentionsInsurance: true })], answers: { coverage: "employer_or_marketplace", claimDenied: "yes", denialDate: "2026-12-01" } },
  {
    name: "collections and credit report while applying for help",
    docs: [bill(er(), { chargesCents: erTotal, amountDueCents: 30000 })],
    answers: { inCollections: "yes", onCreditReport: "yes", assistance: "pending", lastPaymentDate: "2018-01-15", hospital: { ccn: "1", state: "OH" } },
    data: data({
      hospital: NONPROFIT,
      state: {
        code: "OH",
        data: {
          state: "OH",
          name: "Ohio",
          lastVerified: "2026-12-28",
          surpriseBilling: { stateLaw: "none", summary: "No state law found.", citations: [], groundAmbulance: { protected: "no", summary: "No state law found.", citations: [] } },
          charityCare: { stateLaw: "no", summary: "No state law found.", citations: [], freeCareUpToFplPercent: null, discountUpToFplPercent: null, appliesTo: null },
          medicalDebt: {
            creditReporting: { status: "none", summary: "No state law found.", citations: [] },
            interestCap: { status: "none", maxAnnualPercent: null, summary: "No cap found.", citations: [] },
            statuteOfLimitations: { years: 6, basis: "written contracts", summary: "A creditor has 6 years to sue on a written contract.", citations: [{ title: "Example", url: "https://codes.example.gov/1", checked: TODAY }] },
            otherProtections: [],
          },
          facilityFees: { status: "none", summary: "No law found.", citations: [] },
          complaints: { insuranceDepartment: { name: "Example Insurance", url: "https://insurance.example.gov", phone: null }, attorneyGeneral: { name: "Example AG", url: "https://ag.example.gov", phone: null }, citations: [] },
        },
      },
    }),
  },
  { name: "bill never sent to insurance", docs: [bill(er(), { chargesCents: erTotal, amountDueCents: erTotal })], answers: { coverage: "employer_or_marketplace" } },
  { name: "summary bill only", docs: [bill([], { chargesCents: erTotal, amountDueCents: erTotal }, {}, "summary_bill")], answers: {} },
];

const PERSON = {
  senderName: "Sam Example",
  senderAddress: "1 Example Lane\nAnytown, OH 45000",
  recipientAddress: "Billing Office\n100 Sample Street\nAnytown, OH 45000",
  memberId: "EX123456789",
  reason: "My doctor says the care was medically necessary, and the claim had the wrong code.",
  collectorName: "Example Collections",
  referenceNumber: "REF-1234",
  bureauName: "Example Credit Bureau",
};

function letterCase(s: Scenario): LetterCase {
  const d = s.data ?? data();
  const findings = runRules({ documents: s.docs, answers: s.answers }, d, TODAY);
  return { documents: s.docs, findings, answers: s.answers, data: d, today: TODAY };
}

describe("letters for every rule that links to them", () => {
  const rendered = new Map<string, string>();
  for (const s of SCENARIOS) {
    const c = letterCase(s);
    const linked = new Set(c.findings.flatMap((f: Finding) => f.nextSteps.flatMap((step) => (step.kind === "letter" ? [step.template] : []))));
    for (const id of linked) {
      it(`${id} renders for "${s.name}"`, () => {
        const doc = letterById(id)!;
        const { text, missing } = renderDoc(doc, { ...caseValues(c), ...PERSON });
        // Anything the bill doesn't give us must be a field the person can fill in.
        expect(missing.filter((m) => !isFieldKey(m)), `${id}: values nobody can fill in`).toEqual([]);
        expect(text).not.toMatch(/\{\{|\}\}|undefined|NaN|\[object/);
        expect(text).toMatchSnapshot();
        rendered.set(`${id} / ${s.name}`, text);
      });
    }
  }

  it("covers every letter that a rule can recommend", () => {
    const covered = new Set([...rendered.keys()].map((k) => k.split(" / ")[0]));
    for (const id of ["billing-error-dispute", "balance-billing-dispute", "good-faith-estimate-dispute", "financial-assistance", "hold-collections", "insurance-appeal", "credit-report-dispute", "debt-validation", "price-request", "bill-my-insurance", "itemized-bill"]) {
      expect(covered.has(id), id).toBe(true);
    }
  });

  it("reads at grade 8 or below (the plain-language check)", () => {
    const values = { ...caseValues(letterCase(SCENARIOS[0]!)), ...PERSON };
    for (const doc of [...LETTERS, ...SCRIPTS]) {
      const grade = fleschKincaidGrade(renderDoc(doc, values).text);
      expect(grade, `${doc.id} reads at grade ${grade.toFixed(1)}`).toBeLessThanOrEqual(8);
    }
    for (const doc of LETTERS) expect(fleschKincaidGrade(`${doc.summary} ${doc.basis}`), `${doc.id} summary`).toBeLessThanOrEqual(8);
  });
});

describe("readability helpers", () => {
  it("counts syllables and keeps only prose", () => {
    expect(syllables("bill")).toBe(1);
    expect(syllables("insurance")).toBe(3);
    expect(syllables("a")).toBe(1);
    expect(syllables("123")).toBe(0);
    expect(proseOf("Re: Account 123\nThis is a sentence about the bill.\nhttps://example.gov/x")).toBe("This is a sentence about the bill.");
    expect(fleschKincaidGrade("")).toBe(0);
  });
});

describe("the plan", () => {
  it("puts deadlines first, then likely mistakes, and groups findings by letter", () => {
    const c = letterCase(SCENARIOS[0]!);
    const plan = buildPlan(c.findings);
    expect(plan[0]!.deadline).toBeDefined();
    expect(plan.find((s) => s.letter === "billing-error-dispute")!.covers.length).toBeGreaterThanOrEqual(2);
    const dated = plan.filter((s) => s.deadline).map((s) => s.deadline!.date);
    expect(dated).toEqual([...dated].sort());
    expect(buildPlan([])).toEqual([]);
  });
});

describe("calendar reminders", () => {
  it("builds a valid calendar with an all-day event and a reminder a week before", () => {
    const ics = buildIcs([{ date: "2027-03-25", title: "Dispute deadline, Example Hospital", description: "Start the dispute; call 1-800-985-3059.\nKeep your receipt." }], new Date("2026-12-28T12:00:00Z"));
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("DTSTART;VALUE=DATE:20270325");
    expect(ics).toContain("DTEND;VALUE=DATE:20270326");
    expect(ics).toContain("TRIGGER:-P7D");
    expect(ics).toContain("SUMMARY:Dispute deadline\\, Example Hospital");
    expect(ics).toContain("call 1-800-985-3059.\\nKeep");
    expect(ics.trimEnd().endsWith("END:VCALENDAR")).toBe(true);
    for (const l of ics.split("\r\n")) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
  });

  it("folds long lines", () => {
    const folded = foldLine(`DESCRIPTION:${"x".repeat(200)}`);
    expect(folded.split("\r\n ").join("")).toBe(`DESCRIPTION:${"x".repeat(200)}`);
    expect(foldLine("SHORT")).toBe("SHORT");
  });
});

describe("PDFs", () => {
  const pdfjs = { getDocument } as unknown as PdfJsLike;
  const standardFontDataUrl = path.join(process.cwd(), "node_modules", "pdfjs-dist", "standard_fonts") + path.sep;
  const textOf = async (bytes: Uint8Array) => (await extractPdfText(pdfjs, bytes, { extraParams: { standardFontDataUrl } })).pages.flatMap((p) => p.items.map((i) => i.text)).join(" ");

  it("makes a letter PDF with the letter's words", async () => {
    const c = letterCase(SCENARIOS[0]!);
    const { text } = renderDoc(letterById("billing-error-dispute")!, { ...caseValues(c), ...PERSON });
    const all = await textOf(await letterPdf("Dispute billing errors", text));
    expect(all).toContain("Sam Example");
    expect(all).toContain("Listed twice");
    expect(all).toMatch(/Page 1 of \d/);
  });

  it("makes a findings report and spreads long text over pages", async () => {
    const c = letterCase(SCENARIOS[0]!);
    const blocks = reportBlocks(c.documents, c.findings, [], TODAY);
    expect(blocks[0]!.text).toBe("Bill check report");
    expect(blocks.some((b) => b.text.includes("Rule DUP-01"))).toBe(true);
    const long = await renderPdf([{ text: "Title", style: "title" }, { text: Array.from({ length: 120 }, (_, i) => `- Item ${i + 1}: a line that is long enough to wrap onto a second line when the page is narrow`).join("\n") }], { title: "Long", footer: "Test" });
    const all = await textOf(long);
    expect(all).toMatch(/Page 1 of [2-9]/);
  });

  it("swaps characters the standard fonts can't draw", () => {
    expect(toWinAnsi("≤ $5 × 2 → ok — “quoted” • fine")).toBe("<= $5 x 2 -> ok — “quoted” • fine");
    expect(toWinAnsi("emoji 😀")).toBe("emoji ?");
  });
});
