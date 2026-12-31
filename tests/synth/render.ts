/**
 * Draws a scenario as a PDF bill in one of several layouts, and records the
 * truth: exactly what was printed, in the shape the reader should return.
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { addDays, type IsoDate } from "../../src/lib/dates";
import { Rng } from "./random";
import type { Scenario, TruthLine } from "./scenario";

export type LayoutName =
  | "hospital_itemized"
  | "hospital_grouped"
  | "physician_statement"
  | "summary_bill"
  | "monospace"
  | "lab_bill";

export type DateFormat = "MM/DD/YYYY" | "MM/DD/YY" | "M/D/YYYY" | "YYYY-MM-DD" | "DD-MON-YY" | "Mon D, YYYY";
export type MoneyFormat = "plain" | "dollar";
export type NegativeStyle = "minus" | "parens" | "trailingMinus" | "CR";

export type Style = {
  layout: LayoutName;
  font: "Helvetica" | "TimesRoman" | "Courier";
  fontSize: number;
  dateFormat: DateFormat;
  moneyFormat: MoneyFormat;
  negativeStyle: NegativeStyle;
  dateOncePerDay: boolean;
  showUnitPrice: boolean;
  modifierStyle: "none" | "appended" | "column";
  labelVariant: number;
  columnOrder: number;
  descriptionWidth: number;
  summaryAt: "top" | "bottom";
  paymentLinesInDetail: boolean;
  rules: boolean;
  zebra: boolean;
  rowGap: number;
  upperCase: boolean;
  stub: boolean;
  labelValueSameCell: boolean;
};

export type TruthDoc = {
  id: string;
  seed: number;
  layout: LayoutName;
  kind: "itemized_bill" | "summary_bill";
  style: Style;
  header: {
    provider: string;
    statementDate: IsoDate;
    dueDate: IsoDate;
    accountNumber: string;
    admissionDate?: IsoDate;
    dischargeDate?: IsoDate;
    serviceFromDate: IsoDate;
    serviceToDate: IsoDate;
    mentionsInsurance: boolean;
    totals: {
      chargesCents: number;
      insurancePaymentsCents?: number;
      adjustmentsCents?: number;
      patientPaymentsCents?: number;
      amountDueCents: number;
    };
  };
  lines: {
    date: IsoDate;
    revenueCode?: string;
    code?: string;
    modifiers: string[];
    description: string;
    units: number;
    amountCents: number;
    kind: "charge" | "payment" | "adjustment";
  }[];
  seededErrors: Scenario["seededErrors"];
  pageCount: number;
};

const MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const MON_TITLE = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatDate(iso: IsoDate, format: DateFormat): string {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  const mm = String(m).padStart(2, "0");
  const dd = String(d).padStart(2, "0");
  switch (format) {
    case "MM/DD/YYYY":
      return `${mm}/${dd}/${y}`;
    case "MM/DD/YY":
      return `${mm}/${dd}/${String(y).slice(2)}`;
    case "M/D/YYYY":
      return `${m}/${d}/${y}`;
    case "YYYY-MM-DD":
      return iso;
    case "DD-MON-YY":
      return `${dd}-${MON[m - 1]}-${String(y).slice(2)}`;
    case "Mon D, YYYY":
      return `${MON_TITLE[m - 1]} ${d}, ${y}`;
  }
}

export function formatMoney(cents: number, style: Pick<Style, "moneyFormat" | "negativeStyle">): string {
  const abs = Math.abs(cents);
  const body = (abs / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const withSign = style.moneyFormat === "dollar" ? `$${body}` : body;
  if (cents >= 0) return withSign;
  switch (style.negativeStyle) {
    case "minus":
      return `-${withSign}`;
    case "parens":
      return `(${withSign})`;
    case "trailingMinus":
      return `${withSign}-`;
    case "CR":
      return `${withSign} CR`;
  }
}

export function pickStyle(rng: Rng, scenario: Scenario): Style {
  const layout: LayoutName =
    scenario.encounter === "physician"
      ? "physician_statement"
      : scenario.encounter === "lab_only"
        ? rng.pickWeighted<LayoutName>([["lab_bill", 6], ["hospital_itemized", 3], ["summary_bill", 1]])
        : rng.pickWeighted<LayoutName>([
            ["hospital_itemized", 9],
            ["hospital_grouped", 4],
            ["monospace", 3],
            ["summary_bill", 2],
          ]);
  const font = layout === "monospace" ? "Courier" : rng.pickWeighted<Style["font"]>([["Helvetica", 6], ["TimesRoman", 2], ["Courier", 1]]);
  return {
    layout,
    font,
    fontSize: layout === "monospace" ? rng.pick([7.5, 8]) : rng.pick([7.5, 8, 8.5, 9, 9.5, 10]),
    dateFormat: rng.pickWeighted<DateFormat>([["MM/DD/YYYY", 6], ["MM/DD/YY", 3], ["M/D/YYYY", 1], ["YYYY-MM-DD", 1], ["DD-MON-YY", 1], ["Mon D, YYYY", 1]]),
    moneyFormat: rng.chance(0.3) ? "dollar" : "plain",
    negativeStyle: rng.pick(["minus", "parens", "trailingMinus", "CR"] as const),
    dateOncePerDay: rng.chance(0.25),
    showUnitPrice: layout === "hospital_itemized" && rng.chance(0.3),
    modifierStyle: rng.pickWeighted<Style["modifierStyle"]>([["none", 5], ["appended", 2], ["column", 1]]),
    labelVariant: rng.int(0, 3),
    columnOrder: rng.int(0, 2),
    descriptionWidth: rng.pick([150, 170, 190, 220, 250]),
    summaryAt: rng.chance(0.5) ? "top" : "bottom",
    paymentLinesInDetail: layout === "hospital_itemized" && rng.chance(0.3),
    rules: rng.chance(0.5),
    zebra: rng.chance(0.25),
    rowGap: rng.pick([1.35, 1.5, 1.65, 1.8]),
    upperCase: rng.chance(0.5),
    stub: rng.chance(0.35),
    labelValueSameCell: rng.chance(0.5),
  };
}

type Field = "date" | "rev" | "code" | "mod" | "desc" | "qty" | "unitPrice" | "amount" | "ins" | "adj" | "bal";
type ColumnSpec = { field: Field; label: string; width: number; align: "left" | "right" };

const LABELS: Record<Field, string[]> = {
  date: ["Date", "Service Date", "Svc Date", "DOS"],
  rev: ["Rev", "Rev Code", "RC", "Rev Cd"],
  code: ["CPT/HCPCS", "HCPCS", "Code", "CPT Code"],
  mod: ["Mod", "Modifier", "Mod", "Mods"],
  desc: ["Description", "Service Description", "Item Description", "Description of Service"],
  qty: ["Qty", "Units", "Quantity", "Qty"],
  unitPrice: ["Unit Price", "Price", "Unit Charge", "Rate"],
  amount: ["Charges", "Amount", "Total", "Charge"],
  ins: ["Ins Paid", "Insurance Paid", "Insurance Payments", "Plan Paid"],
  adj: ["Adjustments", "Adj", "Adjustment", "Discounts"],
  bal: ["Balance", "Patient Balance", "Pt Resp", "Your Balance"],
};

function columnsFor(style: Style, scenario: Scenario): ColumnSpec[] {
  const L = (f: Field) => LABELS[f][style.labelVariant % LABELS[f].length]!;
  const date: ColumnSpec = { field: "date", label: L("date"), width: style.dateFormat === "Mon D, YYYY" ? 66 : style.dateFormat === "MM/DD/YY" ? 44 : 56, align: "left" };
  const rev: ColumnSpec = { field: "rev", label: L("rev"), width: 34, align: "left" };
  const code: ColumnSpec = { field: "code", label: L("code"), width: style.modifierStyle === "appended" ? 66 : 54, align: "left" };
  const mod: ColumnSpec = { field: "mod", label: L("mod"), width: 34, align: "left" };
  const desc: ColumnSpec = { field: "desc", label: L("desc"), width: style.descriptionWidth, align: "left" };
  const qty: ColumnSpec = { field: "qty", label: L("qty"), width: 34, align: "right" };
  const unitPrice: ColumnSpec = { field: "unitPrice", label: L("unitPrice"), width: 62, align: "right" };
  const amount: ColumnSpec = { field: "amount", label: L("amount"), width: 70, align: "right" };
  const withMod = (cols: ColumnSpec[]) => (style.modifierStyle === "column" ? cols.flatMap((c) => (c.field === "code" ? [c, mod] : [c])) : cols);

  switch (style.layout) {
    case "physician_statement": {
      const narrowDesc = { ...desc, width: Math.min(style.descriptionWidth, 150) };
      return withMod([
        { ...date, label: ["Date of Service", "DOS", "Date", "Service Date"][style.labelVariant]! },
        { ...code, label: ["CPT", "Code", "Procedure Code", "CPT Code"][style.labelVariant]! },
        narrowDesc,
        { ...amount, label: ["Charges", "Charge", "Amount", "Charges"][style.labelVariant]!, width: 58 },
        { field: "ins", label: L("ins"), width: 58, align: "right" },
        { field: "adj", label: L("adj"), width: 58, align: "right" },
        { field: "bal", label: L("bal"), width: 58, align: "right" },
      ]);
    }
    case "lab_bill": {
      const cols: ColumnSpec[] = [
        { ...date, label: ["Date of Service", "Collected", "Date", "Service Date"][style.labelVariant]! === "Collected" ? "Date" : ["Date of Service", "Date", "Date", "Service Date"][style.labelVariant]! },
        { ...code, label: ["Test Code", "CPT Code", "Code", "CPT"][style.labelVariant]! },
        { ...desc, label: ["Test Name", "Test Description", "Description", "Test"][style.labelVariant]! },
      ];
      if (scenario.lines.some((l) => l.units > 1)) cols.push(qty);
      cols.push({ ...amount, label: ["Amount", "Fee", "Charge", "Amount"][style.labelVariant]! });
      return withMod(cols);
    }
    default: {
      const orders: ColumnSpec[][] = [
        [date, rev, code, desc, qty],
        [date, code, rev, desc, qty],
        [rev, date, code, desc, qty],
      ];
      let cols = orders[style.columnOrder % orders.length]!;
      if (style.layout === "hospital_grouped") cols = cols.filter((c) => c.field !== "rev");
      if (style.showUnitPrice) cols = [...cols, unitPrice];
      return withMod([...cols, amount]);
    }
  }
}

function textFor(field: Field, line: TruthLine, style: Style, showDate: boolean): string {
  switch (field) {
    case "date":
      return showDate ? formatDate(line.date, style.dateFormat) : "";
    case "rev":
      return line.revenueCode ?? "";
    case "code":
      if (!line.code) return "";
      return style.modifierStyle === "appended" && line.modifiers.length ? `${line.code}-${line.modifiers.join("-")}` : line.code;
    case "mod":
      return line.modifiers.join(" ");
    case "desc":
      return line.description;
    case "qty":
      return line.kind === "charge" ? String(line.units) : "";
    case "unitPrice":
      return line.kind === "charge" ? formatMoney(line.unitPriceCents, style) : "";
    case "amount":
      return formatMoney(line.amountCents, style);
    case "ins":
      return line.insurancePaidCents !== undefined ? formatMoney(line.insurancePaidCents, style) : "";
    case "adj":
      return line.adjustmentCents !== undefined ? formatMoney(line.adjustmentCents, style) : "";
    case "bal":
      return line.patientBalanceCents !== undefined ? formatMoney(line.patientBalanceCents, style) : "";
  }
}

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= width || !current) current = candidate;
    else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

const REV_GROUP_NAMES: Record<string, string> = {
  "0110": "ROOM & BOARD PRIVATE",
  "0120": "ROOM & BOARD SEMI-PRIVATE",
  "0200": "INTENSIVE CARE",
  "0250": "PHARMACY",
  "0258": "PHARMACY IV SOLUTIONS",
  "0260": "IV THERAPY",
  "0270": "MED/SURG SUPPLIES",
  "0272": "STERILE SUPPLIES",
  "0300": "LABORATORY",
  "0301": "LAB CHEMISTRY",
  "0302": "LAB IMMUNOLOGY",
  "0305": "LAB HEMATOLOGY",
  "0306": "LAB MICROBIOLOGY",
  "0310": "PATHOLOGY",
  "0320": "RADIOLOGY DIAGNOSTIC",
  "0324": "RADIOLOGY CHEST",
  "0350": "CT SCAN",
  "0360": "OPERATING ROOM",
  "0370": "ANESTHESIA",
  "0402": "ULTRASOUND",
  "0420": "PHYSICAL THERAPY",
  "0424": "PHYSICAL THERAPY EVAL",
  "0450": "EMERGENCY ROOM",
  "0483": "ECHOCARDIOLOGY",
  "0510": "CLINIC",
  "0540": "AMBULANCE",
  "0610": "MRI",
  "0636": "DRUGS DETAIL CODING",
  "0710": "RECOVERY ROOM",
  "0730": "EKG/ECG",
  "0750": "GI SERVICES",
  "0762": "OBSERVATION",
};

export async function renderBill(scenario: Scenario, style: Style, options: { banner?: string } = {}): Promise<{ bytes: Uint8Array; truth: TruthDoc }> {
  const rng = new Rng(scenario.seed * 7 + 11);
  const pdf = await PDFDocument.create();
  pdf.setTitle("Statement");
  pdf.setProducer("Synthetic bill generator (test data)");
  pdf.setCreator("TrueTotal tests");
  const regular = await pdf.embedFont(style.font === "Courier" ? StandardFonts.Courier : style.font === "TimesRoman" ? StandardFonts.TimesRoman : StandardFonts.Helvetica);
  const bold = await pdf.embedFont(style.font === "Courier" ? StandardFonts.CourierBold : style.font === "TimesRoman" ? StandardFonts.TimesRomanBold : StandardFonts.HelveticaBold);
  const size = style.fontSize;
  const ink = rgb(0.08, 0.08, 0.1);
  const grey = rgb(0.45, 0.45, 0.5);
  const W = 612;
  const H = 792;
  const left = 40;
  const right = W - 40;
  const pages: PDFPage[] = [];
  let page = pdf.addPage([W, H]);
  pages.push(page);

  const caseText = (t: string) => (style.upperCase ? t.toUpperCase() : t);
  const draw = (p: PDFPage, text: string, x: number, y: number, opts: { font?: PDFFont; size?: number; align?: "left" | "right"; color?: ReturnType<typeof rgb> } = {}) => {
    const f = opts.font ?? regular;
    const s = opts.size ?? size;
    const width = f.widthOfTextAtSize(text, s);
    p.drawText(text, { x: opts.align === "right" ? x - width : x, y, size: s, font: f, color: opts.color ?? ink });
  };

  // Printed lines (truth): description case and payment lines depend on the style.
  const printed: TruthLine[] = scenario.lines.map((l) => ({ ...l, description: caseText(l.description), modifiers: style.modifierStyle === "none" ? [] : l.modifiers }));
  if (style.paymentLinesInDetail) {
    const payDate = addDays(scenario.serviceTo, rng.int(14, 30));
    if (scenario.totals.insurancePaymentsCents !== 0 && scenario.insurance) {
      printed.push({ date: payDate, modifiers: [], description: caseText(`Insurance payment - ${scenario.insurance.name}`), units: 1, unitPriceCents: scenario.totals.insurancePaymentsCents, amountCents: scenario.totals.insurancePaymentsCents, kind: "payment", category: "payment" });
    }
    if (scenario.totals.adjustmentsCents !== 0) {
      printed.push({ date: payDate, modifiers: [], description: caseText("Contractual adjustment"), units: 1, unitPriceCents: scenario.totals.adjustmentsCents, amountCents: scenario.totals.adjustmentsCents, kind: "adjustment", category: "payment" });
    }
  }

  // --- Page 1 heading ---
  if (options.banner) {
    page.drawRectangle({ x: 0, y: H - 22, width: W, height: 22, color: rgb(1, 0.85, 0.4) });
    draw(page, options.banner, W / 2 - bold.widthOfTextAtSize(options.banner, 9) / 2, H - 15, { font: bold, size: 9 });
  }
  let y = H - 46 - (options.banner ? 8 : 0);
  draw(page, scenario.provider.name, left, y, { font: bold, size: size + 6 });
  y -= size + 8;
  for (const line of scenario.provider.address) {
    draw(page, line, left, y, { color: grey });
    y -= size + 3;
  }
  draw(page, `Phone ${scenario.provider.phone}`, left, y, { color: grey });
  const title = style.layout === "summary_bill" ? rng.pick(["PATIENT STATEMENT", "STATEMENT", "Billing Statement"]) : rng.pick(["ITEMIZED STATEMENT", "Itemized Bill", "STATEMENT OF ACCOUNT", "Patient Statement"]);
  draw(page, title, right, H - 46, { font: bold, size: size + 4, align: "right" });

  const facts: [string, string][] = [
    [rng.pick(["Statement Date", "Statement Date:", "Bill Date"]), formatDate(scenario.statementDate, style.dateFormat)],
    [rng.pick(["Account Number", "Account #", "Acct No.", "Patient Account"]), scenario.accountNumber],
    [rng.pick(["Due Date", "Please Pay By", "Payment Due"]), formatDate(scenario.dueDate, style.dateFormat)],
  ];
  if (scenario.admissionDate && scenario.dischargeDate) {
    facts.push(["Admission Date", formatDate(scenario.admissionDate, style.dateFormat)]);
    facts.push(["Discharge Date", formatDate(scenario.dischargeDate, style.dateFormat)]);
  } else {
    facts.push([rng.pick(["Dates of Service", "Service Dates"]), `${formatDate(scenario.serviceFrom, style.dateFormat)} - ${formatDate(scenario.serviceTo, style.dateFormat)}`]);
  }
  if (scenario.insurance) facts.push([rng.pick(["Primary Insurance", "Insurance", "Payer"]), scenario.insurance.name]);

  let fy = H - 46 - size - 14;
  const factX = 330;
  for (const [label, value] of facts) {
    const cleanLabel = label.replace(/:$/, "");
    if (style.labelValueSameCell) {
      draw(page, `${cleanLabel}: ${value}`, factX, fy);
    } else {
      draw(page, cleanLabel, factX, fy, { font: bold });
      draw(page, value, factX + 110, fy);
    }
    fy -= size + 5;
  }

  // Patient block (fictional; the reader must not pick this up).
  y = Math.min(y, fy) - size - 14;
  draw(page, rng.pick(["Patient", "Patient Name", "Guarantor"]) + ": " + scenario.patient.name, left, y, { font: bold });
  y -= size + 3;
  for (const line of scenario.patient.address) {
    draw(page, line, left, y);
    y -= size + 3;
  }
  if (rng.chance(0.4)) {
    draw(page, `Date of Birth: ${formatDate(scenario.patient.dob, "MM/DD/YYYY")}`, left, y);
    y -= size + 3;
  }
  if (scenario.insurance && rng.chance(0.6)) {
    draw(page, `Member ID: ${scenario.insurance.memberId}`, left, y);
    y -= size + 3;
  }
  y -= 10;

  const summaryRows: [string, number][] = [[rng.pick(["Total Charges", "Total Charges:", "Total Billed Charges"]), scenario.totals.chargesCents]];
  if (scenario.totals.insurancePaymentsCents !== 0) summaryRows.push([rng.pick(["Insurance Payments", "Payments from Insurance", "Insurance Paid"]), scenario.totals.insurancePaymentsCents]);
  if (scenario.totals.adjustmentsCents !== 0) summaryRows.push([rng.pick(["Adjustments", "Total Adjustments", "Discounts"]), scenario.totals.adjustmentsCents]);
  if (scenario.totals.patientPaymentsCents !== 0) summaryRows.push([rng.pick(["Patient Payments", "Your Payments", "Payments Received"]), scenario.totals.patientPaymentsCents]);
  const dueLabel = rng.pick(["Amount Due", "Balance Due", "Please Pay This Amount", "Patient Balance", "Total Amount Due"]);
  summaryRows.push([dueLabel, scenario.totals.amountDueCents]);

  const drawSummary = (p: PDFPage, top: number): number => {
    const boxLeft = 330;
    const rowH = size + 6;
    const height = rowH * summaryRows.length + 12;
    p.drawRectangle({ x: boxLeft - 8, y: top - height + 4, width: right - boxLeft + 8, height, borderColor: grey, borderWidth: 0.6 });
    let sy = top - rowH + 2;
    summaryRows.forEach(([label, cents], index) => {
      const isDue = index === summaryRows.length - 1;
      draw(p, label.replace(/:$/, ""), boxLeft, sy, { font: isDue ? bold : regular });
      draw(p, formatMoney(cents, style), right - 6, sy, { font: isDue ? bold : regular, align: "right" });
      sy -= rowH;
    });
    return top - height - 10;
  };

  if (style.summaryAt === "top" || style.layout === "summary_bill") y = drawSummary(page, y);

  // --- Line table ---
  const columns = columnsFor(style, scenario);
  // Keep the table inside the page: shrink the description column if needed.
  const totalWidth = columns.reduce((sum, c) => sum + c.width + 8, -8);
  const overflow = totalWidth - (right - left);
  if (overflow > 0) {
    const desc = columns.find((c) => c.field === "desc");
    if (desc) desc.width = Math.max(110, desc.width - overflow);
  }
  const xs: number[] = [];
  {
    let x = left;
    for (const c of columns) {
      xs.push(x);
      x += c.width + 8;
    }
  }
  const tableRight = xs[xs.length - 1]! + columns[columns.length - 1]!.width;
  const rowH = size * style.rowGap;
  // The payment stub takes the bottom of page 1.
  const bottomFor = (p: PDFPage) => (style.stub && p === pages[0] ? 140 : 60);
  const mono = style.layout === "monospace";
  const monoWidths = columns.map((c) => Math.max(c.label.length, Math.round(c.width / (size * 0.6))));

  const monoRow = (cells: string[]) =>
    cells
      .map((text, i) => (columns[i]!.align === "right" ? text.padStart(monoWidths[i]!) : text.padEnd(monoWidths[i]!)))
      .join("  ");

  const drawHeader = (p: PDFPage, top: number): number => {
    if (mono) {
      draw(p, monoRow(columns.map((c) => c.label.toUpperCase())), left, top, { font: bold });
    } else {
      columns.forEach((c, i) => draw(p, c.label, c.align === "right" ? xs[i]! + c.width : xs[i]!, top, { font: bold, align: c.align }));
    }
    p.drawLine({ start: { x: left, y: top - 3 }, end: { x: mono ? right : tableRight, y: top - 3 }, thickness: 0.7, color: grey });
    return top - rowH - 2;
  };

  const truthLines: TruthDoc["lines"] = [];

  if (style.layout !== "summary_bill") {
    y = drawHeader(page, y - 4);
    let lastDate = "";
    let lastRev = "";
    let groupTotal = 0;
    const groupLines = style.layout === "hospital_grouped";
    const descIndex = columns.findIndex((c) => c.field === "desc");

    const newPage = () => {
      draw(page, "Continued on next page", right, 40, { color: grey, align: "right" });
      page = pdf.addPage([W, H]);
      pages.push(page);
      let top = H - 50;
      draw(page, `${scenario.provider.name}  -  Account ${scenario.accountNumber}`, left, top, { color: grey });
      top -= rowH + 6;
      return drawHeader(page, top);
    };

    const closeGroup = () => {
      if (groupLines && lastRev) {
        if (y < bottomFor(page) + rowH) y = newPage();
        draw(page, `TOTAL ${lastRev} ${REV_GROUP_NAMES[lastRev] ?? ""}`.trim(), xs[descIndex]!, y, { font: bold });
        draw(page, formatMoney(groupTotal, style), tableRight, y, { font: bold, align: "right" });
        y -= rowH * 1.4;
      }
    };

    printed.forEach((line, index) => {
      if (groupLines && (line.revenueCode ?? "") !== lastRev && line.kind === "charge") {
        closeGroup();
        lastRev = line.revenueCode ?? "";
        groupTotal = 0;
        if (y < bottomFor(page) + rowH * 3) y = newPage();
        draw(page, `${lastRev}  ${REV_GROUP_NAMES[lastRev] ?? "OTHER SERVICES"}`, left, y, { font: bold });
        y -= rowH;
        lastDate = "";
      }
      groupTotal += line.amountCents;
      const showDate = !(style.dateOncePerDay && line.date === lastDate && line.kind === "charge");
      lastDate = line.date;
      // Fixed-width statements cut long descriptions off at the column width.
      const descLines = mono ? [line.description.slice(0, monoWidths[descIndex]!).trimEnd()] : wrap(line.description, regular, size, columns[descIndex]!.width);
      const needed = rowH + (descLines.length - 1) * size * 1.15;
      if (y - needed < bottomFor(page)) {
        y = newPage();
        lastDate = "";
      }
      if (style.zebra && index % 2 === 1 && !mono) {
        page.drawRectangle({ x: left - 2, y: y - size * 0.35, width: tableRight - left + 4, height: size * 1.3, color: rgb(0.94, 0.95, 0.95) });
      }
      const cells = columns.map((c) => (c.field === "desc" ? descLines[0]! : textFor(c.field, line, style, showDate)));
      if (mono) {
        draw(page, monoRow(cells), left, y);
      } else {
        columns.forEach((c, i) => {
          if (c.field === "desc") {
            descLines.forEach((text, k) => draw(page, text, xs[i]!, y - k * size * 1.15));
          } else if (cells[i]) {
            draw(page, cells[i]!, c.align === "right" ? xs[i]! + c.width : xs[i]!, y, { align: c.align });
          }
        });
      }
      if (style.rules && !mono) {
        const lineBottom = y - (descLines.length - 1) * size * 1.15 - size * 0.45;
        page.drawLine({ start: { x: left, y: lineBottom }, end: { x: tableRight, y: lineBottom }, thickness: 0.25, color: rgb(0.8, 0.8, 0.82) });
      }
      y -= needed;
      truthLines.push({
        date: line.date,
        // Grouped bills print the revenue code as a section heading, which applies to every line under it.
        revenueCode: columns.some((c) => c.field === "rev") || (groupLines && line.kind === "charge") ? line.revenueCode : undefined,
        code: line.code,
        modifiers: line.modifiers,
        description: descLines.join(" "),
        units: columns.some((c) => c.field === "qty") ? line.units : 1,
        amountCents: line.amountCents,
        kind: line.kind,
      });
    });
    closeGroup();
    y -= 6;
    page.drawLine({ start: { x: left, y: y + rowH * 0.6 }, end: { x: tableRight, y: y + rowH * 0.6 }, thickness: 0.7, color: grey });
    if (style.summaryAt === "bottom") {
      if (y < bottomFor(page) + rowH * (summaryRows.length + 3)) {
        page = pdf.addPage([W, H]);
        pages.push(page);
        y = H - 60;
      }
      y = drawSummary(page, y);
    }
  }

  // Payment stub at the bottom of page 1.
  const first = pages[0]!;
  if (style.stub) {
    first.drawLine({ start: { x: left, y: 120 }, end: { x: right, y: 120 }, thickness: 0.5, color: grey, dashArray: [3, 3] });
    draw(first, "Please detach and return this part with your payment.", left, 106, { color: grey, size: size - 1 });
    draw(first, `Account Number: ${scenario.accountNumber}`, left, 90);
    draw(first, `Amount Due: ${formatMoney(scenario.totals.amountDueCents, style)}`, left, 76, { font: bold });
    draw(first, "Amount Enclosed: $____________", 330, 76);
  }

  pages.forEach((p, i) => draw(p, `Page ${i + 1} of ${pages.length}`, right, 24, { color: grey, align: "right", size: size - 1 }));

  const bytes = await pdf.save();
  const truth: TruthDoc = {
    id: scenario.id,
    seed: scenario.seed,
    layout: style.layout,
    kind: style.layout === "summary_bill" ? "summary_bill" : "itemized_bill",
    style,
    header: {
      provider: scenario.provider.name,
      statementDate: scenario.statementDate,
      dueDate: scenario.dueDate,
      accountNumber: scenario.accountNumber,
      admissionDate: scenario.admissionDate,
      dischargeDate: scenario.dischargeDate,
      serviceFromDate: scenario.serviceFrom,
      serviceToDate: scenario.serviceTo,
      mentionsInsurance: Boolean(scenario.insurance),
      totals: {
        chargesCents: scenario.totals.chargesCents,
        insurancePaymentsCents: scenario.totals.insurancePaymentsCents || undefined,
        adjustmentsCents: scenario.totals.adjustmentsCents || undefined,
        patientPaymentsCents: scenario.totals.patientPaymentsCents || undefined,
        amountDueCents: scenario.totals.amountDueCents,
      },
    },
    lines: truthLines,
    seededErrors: scenario.seededErrors,
    pageCount: pages.length,
  };
  return { bytes, truth };
}
