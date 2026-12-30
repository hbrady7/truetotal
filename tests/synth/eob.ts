/**
 * Draws an Explanation of Benefits for a fictional encounter, in one of several
 * layouts, and records the truth: exactly what was printed. Can also line a
 * bill up with its EOB, so a clean bill asks for exactly what the EOB says.
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { addDays, type IsoDate } from "../../src/lib/dates";
import { Rng } from "./random";
import { formatDate, formatMoney, type DateFormat } from "./render";
import type { Scenario } from "./scenario";

export type EobColumn = "date" | "desc" | "code" | "billed" | "discount" | "allowed" | "planPaid" | "deductible" | "copay" | "coinsurance" | "notCovered" | "owe";

export type EobStyle = {
  font: "Helvetica" | "TimesRoman" | "Courier";
  fontSize: number;
  dateFormat: DateFormat;
  moneyFormat: "plain" | "dollar";
  variant: 0 | 1 | 2;
  labelVariant: number;
  networkStyle: "label" | "sentence";
  totalsLabel: string;
  upperCase: boolean;
};

export type EobTruthLine = {
  date: IsoDate;
  code?: string;
  description: string;
  billedCents: number;
  allowedCents: number;
  planPaidCents: number;
  deductibleCents: number;
  copayCents: number;
  coinsuranceCents: number;
  notCoveredCents: number;
  patientResponsibilityCents: number;
};

export type EobTruth = {
  id: string;
  seed: number;
  style: EobStyle;
  insurerName: string;
  providerName: string;
  claimNumber: string;
  statementDate: IsoDate;
  networkStatus: "in" | "out";
  denied: boolean;
  columns: EobColumn[];
  lines: EobTruthLine[];
  totals: { billedCents: number; allowedCents: number; planPaidCents: number; patientResponsibilityCents: number };
};

const COLUMN_SETS: EobColumn[][] = [
  ["date", "desc", "code", "billed", "allowed", "planPaid", "deductible", "copay", "coinsurance", "notCovered", "owe"],
  ["date", "desc", "billed", "discount", "allowed", "deductible", "coinsurance", "planPaid", "owe"],
  ["date", "code", "billed", "allowed", "planPaid", "owe"],
];

const LABELS: Record<EobColumn, string[]> = {
  date: ["Date of Service", "Service Date", "Dates of Service", "Date"],
  desc: ["Service Description", "Description", "Service", "Type of Service"],
  code: ["Code", "Procedure Code", "CPT/HCPCS", "Code"],
  billed: ["Amount Billed", "Billed", "Billed Charges", "Provider Charges"],
  discount: ["Plan Discount", "Network Savings", "Discount", "Plan Discount"],
  allowed: ["Allowed Amount", "Allowed", "Plan Allowed", "Approved Amount"],
  planPaid: ["Plan Paid", "Plan Pays", "Paid by Plan", "What Your Plan Paid"],
  deductible: ["Deductible", "Deductible", "Deductible", "Deductible"],
  copay: ["Copay", "Copayment", "Copay", "Copay"],
  coinsurance: ["Coinsurance", "Coinsurance", "Coinsurance", "Coinsurance"],
  notCovered: ["Not Covered", "Amount Not Covered", "Not Covered", "Not Covered"],
  owe: ["What You Owe", "You Owe", "Your Share", "Your Responsibility"],
};

const MONEY_COLUMNS = new Set<EobColumn>(["billed", "discount", "allowed", "planPaid", "deductible", "copay", "coinsurance", "notCovered", "owe"]);
const VISIT_CODE = /^99(2[0-1]\d|28[1-5])$/;

export function pickEobStyle(rng: Rng): EobStyle {
  return {
    font: rng.pickWeighted<EobStyle["font"]>([["Helvetica", 6], ["TimesRoman", 2], ["Courier", 1]]),
    fontSize: rng.pick([7, 7.5, 8]),
    dateFormat: rng.pickWeighted<DateFormat>([["MM/DD/YYYY", 6], ["MM/DD/YY", 3], ["Mon D, YYYY", 1], ["YYYY-MM-DD", 1]]),
    moneyFormat: rng.chance(0.5) ? "dollar" : "plain",
    variant: rng.pick([0, 1, 2] as const),
    labelVariant: rng.int(0, 3),
    networkStyle: rng.chance(0.75) ? "label" : "sentence",
    totalsLabel: rng.pick(["Total", "Totals", "Claim totals", "Claim Total"]),
    upperCase: rng.chance(0.4),
  };
}

const INSURERS = ["Example Health Plan", "Sample Mutual Insurance", "Placeholder Blue Plan", "Demo Care HMO", "Fictional Choice PPO"];

/** Works out each line's amounts the way a plan would: allowed amount, deductible, copay, coinsurance, plan payment. */
export function buildEob(s: Scenario, rng: Rng, style: EobStyle, options: { network?: "in" | "out"; denied?: boolean } = {}): EobTruth {
  const network = options.network ?? (rng.chance(0.85) ? "in" : "out");
  const denied = options.denied ?? rng.chance(0.06);
  const columns = COLUMN_SETS[style.variant]!;
  let deductibleLeft = rng.pick([0, 25000, 50000, 100000, 150000]);
  const coinsuranceRate = rng.pick([0.1, 0.2, 0.2, 0.3]);
  const copayAmount = rng.pick([2500, 5000, 15000, 25000]);
  const lines: EobTruthLine[] = s.lines
    .filter((l) => l.kind === "charge")
    .slice(0, 14)
    .map((l) => {
      const billed = l.amountCents;
      const notCovered = denied || rng.chance(0.03);
      if (notCovered) {
        return { date: l.date, code: l.code, description: l.description, billedCents: billed, allowedCents: 0, planPaidCents: 0, deductibleCents: 0, copayCents: 0, coinsuranceCents: 0, notCoveredCents: billed, patientResponsibilityCents: billed };
      }
      const allowed = Math.max(100, Math.round((billed * rng.int(25, 75)) / 100));
      const deductible = Math.min(deductibleLeft, allowed);
      deductibleLeft -= deductible;
      const copay = l.code && VISIT_CODE.test(l.code) ? Math.min(copayAmount, allowed - deductible) : 0;
      const coinsurance = Math.round((allowed - deductible - copay) * coinsuranceRate);
      const owe = deductible + copay + coinsurance;
      return {
        date: l.date,
        code: l.code,
        description: l.description,
        billedCents: billed,
        allowedCents: allowed,
        planPaidCents: allowed - owe,
        deductibleCents: deductible,
        copayCents: copay,
        coinsuranceCents: coinsurance,
        notCoveredCents: 0,
        patientResponsibilityCents: owe,
      };
    });
  const sum = (k: keyof EobTruthLine) => lines.reduce((t, l) => t + (l[k] as number), 0);
  // The whole claim, or any service the plan refused to pay for.
  const anyDenied = denied || lines.some((l) => l.notCoveredCents > 0);
  return {
    id: `eob-${s.seed}`,
    seed: s.seed,
    style,
    insurerName: s.insurance?.name && !/medicare|medicaid/i.test(s.insurance.name) ? s.insurance.name : rng.pick(INSURERS),
    providerName: s.provider.name,
    claimNumber: `${rng.pick(["", "CLM", "E"])}${rng.digits(rng.int(9, 12))}`,
    statementDate: addDays(s.serviceTo, rng.int(10, 30)),
    networkStatus: network,
    denied: anyDenied,
    columns,
    lines,
    totals: { billedCents: sum("billedCents"), allowedCents: sum("allowedCents"), planPaidCents: sum("planPaidCents"), patientResponsibilityCents: sum("patientResponsibilityCents") },
  };
}

/**
 * Makes a bill match its EOB: the plan's payment and the contractual adjustment
 * leave exactly what the EOB says the person owes, plus `extraCents` (a planted
 * error for EOB-01). The bill's own math still adds up.
 */
export function alignBillWithEob(s: Scenario, eob: EobTruth, extraCents = 0): Scenario {
  const charges = s.lines.filter((l) => l.kind === "charge").slice(0, eob.lines.length);
  const covered = eob.lines.filter((l) => l.notCoveredCents === 0);
  const contractual = covered.reduce((t, l) => t + l.billedCents - l.allowedCents, 0);
  const out: Scenario = { ...s, lines: charges.map((l) => ({ ...l, insurancePaidCents: undefined, adjustmentCents: undefined, patientBalanceCents: undefined })), totals: { ...s.totals } };
  out.totals.chargesCents = charges.reduce((t, l) => t + l.amountCents, 0);
  out.totals.insurancePaymentsCents = -eob.totals.planPaidCents;
  out.totals.adjustmentsCents = -(contractual - extraCents);
  out.totals.patientPaymentsCents = 0;
  out.totals.amountDueCents = eob.totals.patientResponsibilityCents + extraCents;
  return out;
}

function cellText(column: EobColumn, line: EobTruthLine, style: EobStyle): string {
  const money = (c: number) => formatMoney(c, { moneyFormat: style.moneyFormat, negativeStyle: "minus" });
  switch (column) {
    case "date":
      return formatDate(line.date, style.dateFormat);
    case "desc":
      return style.upperCase ? line.description.toUpperCase() : line.description;
    case "code":
      return line.code ?? "";
    case "billed":
      return money(line.billedCents);
    case "discount":
      return money(line.billedCents - line.allowedCents - line.notCoveredCents);
    case "allowed":
      return money(line.allowedCents);
    case "planPaid":
      return money(line.planPaidCents);
    case "deductible":
      return money(line.deductibleCents);
    case "copay":
      return money(line.copayCents);
    case "coinsurance":
      return money(line.coinsuranceCents);
    case "notCovered":
      return money(line.notCoveredCents);
    case "owe":
      return money(line.patientResponsibilityCents);
  }
}

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= width || !current) current = candidate;
    else {
      out.push(current);
      current = word;
    }
  }
  if (current) out.push(current);
  return out;
}

export async function renderEob(truth: EobTruth, scenario: Scenario, options: { banner?: string } = {}): Promise<Uint8Array> {
  const style = truth.style;
  const rng = new Rng(truth.seed * 17 + 3);
  const pdf = await PDFDocument.create();
  pdf.setTitle("Explanation of Benefits");
  pdf.setProducer("Synthetic EOB generator (test data)");
  const fontName = style.font === "Courier" ? StandardFonts.Courier : style.font === "TimesRoman" ? StandardFonts.TimesRoman : StandardFonts.Helvetica;
  const boldName = style.font === "Courier" ? StandardFonts.CourierBold : style.font === "TimesRoman" ? StandardFonts.TimesRomanBold : StandardFonts.HelveticaBold;
  const regular = await pdf.embedFont(fontName);
  const bold = await pdf.embedFont(boldName);
  const W = 612;
  const H = 792;
  const left = 36;
  const right = W - 36;
  const page: PDFPage = pdf.addPage([W, H]);
  const ink = rgb(0.08, 0.08, 0.1);
  const grey = rgb(0.42, 0.42, 0.46);
  const draw = (text: string, x: number, y: number, opts: { font?: PDFFont; size?: number; align?: "left" | "right" } = {}) => {
    const f = opts.font ?? regular;
    const s = opts.size ?? style.fontSize;
    const w = f.widthOfTextAtSize(text, s);
    page.drawText(text, { x: opts.align === "right" ? x - w : x, y, size: s, font: f, color: ink });
  };

  if (options.banner) {
    page.drawRectangle({ x: 0, y: H - 22, width: W, height: 22, color: rgb(1, 0.85, 0.35) });
    draw(options.banner, W / 2 - bold.widthOfTextAtSize(options.banner, 9) / 2, H - 15, { font: bold, size: 9 });
  }
  // Heading: the plan's name is the biggest text; the title says it's not a bill.
  let y = H - 44 - (options.banner ? 8 : 0);
  draw(truth.insurerName, left, y, { font: bold, size: style.fontSize + 8 });
  draw("Explanation of Benefits", right, y, { font: bold, size: style.fontSize + 4, align: "right" });
  draw("THIS IS NOT A BILL", right, y - style.fontSize - 8, { font: bold, align: "right" });
  y -= style.fontSize + 26;

  // Member block (fictional; never read).
  draw(`Member: ${scenario.patient.name}`, left, y);
  draw(`Member ID: ${scenario.insurance?.memberId ?? `EX${rng.digits(9)}`}`, left, y - style.fontSize - 4);
  draw(`Group: ${rng.digits(6)}`, left, y - 2 * (style.fontSize + 4));

  // Claim facts.
  const facts: [string, string][] = [
    [rng.pick(["Claim Number", "Claim #", "Claim No."]), truth.claimNumber],
    [rng.pick(["Provider", "Provider Name", "Rendering Provider"]), truth.providerName],
    [rng.pick(["Date Processed", "Statement Date", "Processed On"]), formatDate(truth.statementDate, style.dateFormat)],
  ];
  if (style.networkStyle === "label") facts.push([rng.pick(["Network Status", "Provider Network Status", "Network"]), truth.networkStatus === "in" ? rng.pick(["In-network", "In network"]) : rng.pick(["Out-of-network", "Out of network"])]);
  let fy = y;
  for (const [label, value] of facts) {
    draw(`${label}:`, 330, fy, { font: bold });
    draw(value, 330 + bold.widthOfTextAtSize(`${label}:`, style.fontSize) + 6, fy);
    fy -= style.fontSize + 4;
  }
  y = Math.min(y - 3 * (style.fontSize + 4), fy) - 10;
  if (style.networkStyle === "sentence") {
    draw(truth.networkStatus === "in" ? "This provider is in your plan's network." : "This provider is not in your plan's network.", left, y);
    y -= style.fontSize + 10;
  }

  // The table. Columns are as wide as their labels or contents, shrinking the font if needed.
  const labels = truth.columns.map((c) => LABELS[c][style.labelVariant % LABELS[c].length]!);
  let size = style.fontSize;
  let widths: number[] = [];
  for (; size >= 5.5; size -= 0.5) {
    widths = truth.columns.map((c, i) => {
      const labelWidth = bold.widthOfTextAtSize(labels[i]!, size);
      if (c === "desc") return Math.max(labelWidth, 84);
      const contents = [...truth.lines.map((l) => cellText(c, l, style)), MONEY_COLUMNS.has(c) ? formatMoney(truth.totals.billedCents, { moneyFormat: style.moneyFormat, negativeStyle: "minus" }) : ""];
      return Math.max(labelWidth, ...contents.map((t) => regular.widthOfTextAtSize(t, size)));
    });
    if (widths.reduce((t, w) => t + w, 0) + 8 * (widths.length - 1) <= right - left) break;
  }
  const xs: number[] = [];
  {
    let x = left;
    for (const w of widths) {
      xs.push(x);
      x += w + 8;
    }
  }
  const tableRight = xs[xs.length - 1]! + widths[widths.length - 1]!;
  const rowH = size * 1.6;
  truth.columns.forEach((c, i) => draw(labels[i]!, MONEY_COLUMNS.has(c) ? xs[i]! + widths[i]! : xs[i]!, y, { font: bold, size, align: MONEY_COLUMNS.has(c) ? "right" : "left" }));
  page.drawLine({ start: { x: left, y: y - 3 }, end: { x: tableRight, y: y - 3 }, thickness: 0.6, color: grey });
  y -= rowH + 2;
  for (const line of truth.lines) {
    const descIndex = truth.columns.indexOf("desc");
    const descLines = descIndex >= 0 ? wrap(cellText("desc", line, style), regular, size, widths[descIndex]!) : [];
    truth.columns.forEach((c, i) => {
      if (c === "desc") descLines.forEach((t, k) => draw(t, xs[i]!, y - k * size * 1.15, { size }));
      else {
        const text = cellText(c, line, style);
        if (text) draw(text, MONEY_COLUMNS.has(c) ? xs[i]! + widths[i]! : xs[i]!, y, { size, align: MONEY_COLUMNS.has(c) ? "right" : "left" });
      }
    });
    y -= rowH + Math.max(0, descLines.length - 1) * size * 1.15;
  }
  page.drawLine({ start: { x: left, y: y + rowH * 0.55 }, end: { x: tableRight, y: y + rowH * 0.55 }, thickness: 0.6, color: grey });
  const totalFor = (c: EobColumn): number | undefined => {
    switch (c) {
      case "billed":
        return truth.totals.billedCents;
      case "allowed":
        return truth.totals.allowedCents;
      case "planPaid":
        return truth.totals.planPaidCents;
      case "owe":
        return truth.totals.patientResponsibilityCents;
      default:
        return undefined;
    }
  };
  draw(style.totalsLabel, xs[0]!, y, { font: bold, size });
  truth.columns.forEach((c, i) => {
    const total = totalFor(c);
    if (total !== undefined) draw(formatMoney(total, { moneyFormat: style.moneyFormat, negativeStyle: "minus" }), xs[i]! + widths[i]!, y, { font: bold, size, align: "right" });
  });
  y -= rowH * 2;

  // Footer text the reader should ignore.
  draw("Keep this notice for your records. Compare it with any bill you get from your provider.", left, y, { size: size });
  draw(`Questions? Call member services at 1-800-555-0${rng.digits(3)}.`, left, y - size * 1.6, { size });
  if (truth.lines.every((l) => l.notCoveredCents > 0)) draw("This claim was denied. You have the right to appeal. See the back of this notice.", left, y - size * 3.2, { size });
  page.drawText("Page 1 of 1", { x: right - regular.widthOfTextAtSize("Page 1 of 1", size), y: 24, size, font: regular, color: grey });
  return pdf.save();
}
