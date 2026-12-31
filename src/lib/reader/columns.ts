/**
 * Finds the column header row of a bill table and works out which field each
 * column holds.
 */
import { parseDate } from "@/lib/dates";
import { isModifierList, normalizeRevenueCode, parseCode, parseQuantity, strongMoney } from "./tokens";
import type { Cell, Row } from "./types";

export type ColumnField =
  | "date"
  | "postDate"
  | "revenueCode"
  | "code"
  | "internalCode"
  | "modifiers"
  | "description"
  | "units"
  | "unitPrice"
  | "amount"
  | "insurancePaid"
  | "adjustment"
  | "patientBalance"
  | "allowed"
  | "deductible"
  | "copay"
  | "coinsurance"
  | "notCovered"
  | "remarks";

export type Column = { field: ColumnField; x0: number; x1: number; label: string };

export type ColumnLayout = {
  columns: Column[];
  /** Region boundaries: column i owns [bounds[i], bounds[i+1]). */
  bounds: number[];
  headerRow: Row;
};

/** Ordered from most to least specific; the first match wins. */
const HEADER_PATTERNS: [ColumnField, RegExp][] = [
  ["postDate", /^(post(ing|ed)?\s*date|date\s*posted|trans(action)?\s*date)$/i],
  ["date", /^(service\s*date|svc\.?\s*date|serv\.?\s*date|dates?\s*of\s*service|dos|date\(s\)?|date|from|service\s*dates?|dates?\s*of\s*svc)$/i],
  ["revenueCode", /^(rev(enue)?\.?\s*(code|cd)?|rc|ub\s*code)$/i],
  ["internalCode", /^(charge\s*(code|#|no\.?)|cdm(\s*#)?|item\s*(#|no\.?|code)|chg\s*code|svc\s*code)$/i],
  ["modifiers", /^(mod(ifier)?s?\.?)$/i],
  ["code", /^(cpt(\s*\/\s*hcpcs)?(\s*code)?|hcpcs(\s*\/\s*cpt)?(\s*code)?|cpt\s*\/?\s*hcpcs|proc(edure)?\.?\s*code|code|billing\s*code|cpt\/mod|test\s*code|service\s*code)$/i],
  // "desc\w*" also takes OCR slips like "Descripton".
  ["description", /^(?:(?:(?:item|service|procedure|charge|test)\s*)?desc\w*\.?|services?(?:\s*provided)?|description\s*of\s*services?|type\s*of\s*service|item|procedure|details?|test(?:\s*name)?)$/i],
  // OCR often reads "Qty" as "oty", "0ty" or "Gty".
  ["units", /^([qo0g]ty\.?|qtv|quantity|units?|unit\s*count|days|units\s*\/\s*qty|#)$/i],
  ["unitPrice", /^(unit\s*(price|charge|cost)|price|rate|each)$/i],
  ["insurancePaid", /^(ins(urance)?\.?\s*(paid|payments?|pmt)|plan\s*(paid|pays|payments?)|paid\s*by\s*(insurance|(your\s*)?plan)|insurance\s*paid|what\s*(your\s*)?plan\s*paid)$/i],
  ["adjustment", /^(adj(ustments?|\.)?|discounts?|contractual(\s*adj(ustment)?)?|write[\s-]?off|plan\s*discount|network\s*(savings|discount))$/i],
  ["patientBalance", /^(patient\s*(balance|resp(onsibility)?\.?|owes|portion)|pt\.?\s*(bal|resp)\.?|your\s*(balance|share|responsibility|cost)|balance|you\s*owe|what\s*you\s*owe|amount\s*you\s*(may\s*)?owe|you\s*may\s*owe|member\s*(responsibility|owes)|(maximum\s*)?you\s*may\s*be\s*billed)$/i],
  ["allowed", /^(allowed(\s*amount)?|plan\s*allowed|approved(\s*amount)?|negotiated\s*(rate|amount)|amount\s*allowed)$/i],
  ["deductible", /^(deductible|applied\s*to\s*deductible)$/i],
  ["copay", /^(co-?pay(ment)?)$/i],
  ["coinsurance", /^(co-?insurance)$/i],
  ["notCovered", /^(not\s*covered|non-?covered(\s*amount)?|amount\s*not\s*covered)$/i],
  ["remarks", /^(remarks?(\s*codes?)?|notes?|reason\s*codes?)$/i],
  ["amount", /^(charges?|amount|total(\s*charges?)?|billed(\s*(amount|charges?))?|amount\s*billed|total\s*amount|line\s*total|ext(ended)?\.?\s*(price|amount)|charge\s*amount|provider\s*(charged|charges?)|amount\s*charged|fees?)$/i],
];

export function headerField(text: string): ColumnField | null {
  const t = text.trim().replace(/[:*]+$/, "").replace(/\s+/g, " ");
  if (!t || t.length > 40) return null;
  for (const [field, re] of HEADER_PATTERNS) {
    if (re.test(t)) return field;
  }
  return null;
}

/** Common column labels, for matching labels OCR misspelled by a letter ("Sve Date", "tem Description"). */
const COMMON_LABELS: [string, ColumnField][] = [
  ["service date", "date"],
  ["svc date", "date"],
  ["date of service", "date"],
  ["dates of service", "date"],
  ["rev code", "revenueCode"],
  ["revenue code", "revenueCode"],
  ["cpt/hcpcs", "code"],
  ["hcpcs", "code"],
  ["cpt code", "code"],
  ["procedure code", "code"],
  ["modifier", "modifiers"],
  ["description", "description"],
  ["item description", "description"],
  ["service description", "description"],
  ["description of service", "description"],
  ["quantity", "units"],
  ["units", "units"],
  ["unit price", "unitPrice"],
  ["charges", "amount"],
  ["amount", "amount"],
  ["total charges", "amount"],
  ["insurance paid", "insurancePaid"],
  ["adjustments", "adjustment"],
  ["patient balance", "patientBalance"],
  ["you owe", "patientBalance"],
];

function editDistance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let prev = row[0]!;
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const next = row[j]!;
      row[j] = Math.min(row[j]! + 1, row[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = next;
    }
  }
  return row[b.length]!;
}

/** A label within one typo of a common one (two for long labels), used only for OCR text. */
export function fuzzyHeaderField(text: string): ColumnField | null {
  const t = text.trim().toLowerCase().replace(/[:*.]+$/, "").replace(/\s+/g, " ");
  if (t.length < 5 || t.length > 40) return null;
  let best: { field: ColumnField; distance: number } | null = null;
  let tie = false;
  for (const [label, field] of COMMON_LABELS) {
    const distance = editDistance(t, label);
    if (distance > (label.length >= 12 ? 2 : 1)) continue;
    if (!best || distance < best.distance) {
      best = { field, distance };
      tie = false;
    } else if (distance === best.distance && field !== best.field) tie = true;
  }
  return best && !tie ? best.field : null;
}

const NUMERIC_FIELDS = new Set<ColumnField>([
  "units",
  "unitPrice",
  "amount",
  "insurancePaid",
  "adjustment",
  "patientBalance",
  "allowed",
  "deductible",
  "copay",
  "coinsurance",
  "notCovered",
]);

export function isNumericField(field: ColumnField): boolean {
  return NUMERIC_FIELDS.has(field);
}

/**
 * pdf.js sometimes joins two header labels into one run ("CPT/HCPCS Description").
 * Splits a cell into known labels when its words can be grouped that way.
 */
export function segmentHeaderCell(cell: Cell): Cell[] {
  if (headerField(cell.text)) return [cell];
  // Labels glued with no space ("DateRev CodeHCPCS"): split where a lowercase letter meets a capital.
  const unglue = (t: string) => t.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/([A-Z]{2,})([A-Z][a-z])/g, "$1 $2");
  const spaced = unglue(cell.text);
  const unglued: Cell | null =
    spaced === cell.text
      ? null
      : {
          ...cell,
          text: spaced,
          words: cell.words?.flatMap((w) => {
      const parts = unglue(w.text).split(" ");
      const charWidth = (w.x1 - w.x0) / Math.max(1, w.text.length);
      let offset = 0;
      return parts.map((p) => {
        const box = { text: p, x0: w.x0 + offset * charWidth, x1: w.x0 + (offset + p.length) * charWidth };
        offset += p.length;
        return box;
      });
          }),
        };
  // Every clean reading first; a garbled word (OCR only) is the last resort.
  for (const allowUnknown of [false, true]) {
    for (const candidate of unglued ? [cell, unglued] : [cell]) {
      const segments = segmentWords(candidate, allowUnknown && Boolean(cell.words));
      if (segments) return segments;
    }
  }
  return [cell];
}

/** Splits a header cell into known labels; `allowUnknown` lets one garbled word through (OCR text only). */
function segmentWords(cell: Cell, allowUnknown: boolean): Cell[] | null {
  const words = cellsToWords([cell]);
  if (words.length < 2 || words.length > 10) return null;
  // best[i] = fewest groups covering words[i..] (Infinity if impossible), with the cut points.
  const best: { groups: number; next: number }[] = new Array(words.length + 1);
  best[words.length] = { groups: 0, next: words.length };
  // An unrecognized word costs as much as several groups, so it is only used when nothing else fits.
  const UNKNOWN = 4;
  for (let i = words.length - 1; i >= 0; i -= 1) {
    best[i] = { groups: Number.POSITIVE_INFINITY, next: -1 };
    for (let j = i + 1; j <= words.length; j += 1) {
      const text = words.slice(i, j).map((w) => w.text).join(" ");
      if (headerField(text) && best[j]!.groups + 1 < best[i]!.groups) best[i] = { groups: best[j]!.groups + 1, next: j };
    }
    if (allowUnknown && best[i + 1]!.groups + UNKNOWN < best[i]!.groups) best[i] = { groups: best[i + 1]!.groups + UNKNOWN, next: i + 1 };
  }
  if (!Number.isFinite(best[0]!.groups) || best[0]!.groups < 2) return null;
  const out: Cell[] = [];
  let unknown = 0;
  for (let i = 0; i < words.length; i = best[i]!.next) {
    const group = words.slice(i, best[i]!.next);
    const text = group.map((w) => w.text).join(" ");
    // A garbled label still marks a column (read by the shape of its values, see lines.ts).
    if (!headerField(text)) unknown += 1;
    out.push({ ...cell, text, x0: group[0]!.x0, x1: group[group.length - 1]!.x1, words: undefined });
  }
  // At most one garbled word, next to at least two real labels.
  if (unknown > 1 || out.length - unknown < 2) return null;
  return out;
}

/**
 * Looks for a header row: at least three cells that name known columns,
 * including an amount column, and no money values.
 */
export function detectHeader(row: Row): ColumnLayout | null {
  if (row.cells.length < 2) return null;
  if (/\d\.\d{2}\b/.test(row.text)) return null;
  const cells = row.cells.flatMap(segmentHeaderCell);
  if (cells.length < 3) return null;
  const columns: Column[] = [];
  let known = 0;
  for (const cell of cells) {
    const field = headerField(cell.text) ?? (row.ocr ? fuzzyHeaderField(cell.text) : null);
    if (field) {
      known += 1;
      columns.push({ field, x0: cell.x0, x1: cell.x1, label: cell.text });
    } else if (row.ocr && cell.confidence < 0.25) {
      // On a photo, a smudge in the header row isn't a column (a garbled real label scores higher).
      continue;
    } else {
      // An unknown header (e.g. "Physician") still occupies a column.
      columns.push({ field: "remarks", x0: cell.x0, x1: cell.x1, label: cell.text });
    }
  }
  // On a photo, a garbled description label is the likeliest unknown column: without it every description is lost.
  const unknownColumns = columns.filter((c) => c.field === "remarks" && !headerField(c.label));
  if (row.ocr && unknownColumns.length === 1 && !columns.some((c) => c.field === "description")) unknownColumns[0]!.field = "description";
  const fields = new Set(columns.map((c) => c.field));
  const hasMoney = ["amount", "insurancePaid", "patientBalance", "allowed"].some((f) => fields.has(f as ColumnField));
  if (known < 3 || !hasMoney || known / cells.length < 0.6) return null;
  return withBounds(columns, { ...row, cells });
}

function withBounds(columns: Column[], headerRow: Row): ColumnLayout {
  const sorted = [...columns].sort((a, b) => a.x0 - b.x0);
  const bounds = [Number.NEGATIVE_INFINITY];
  for (let i = 1; i < sorted.length; i += 1) {
    const prev = sorted[i - 1]!;
    const next = sorted[i]!;
    bounds.push((prev.x1 + next.x0) / 2);
  }
  bounds.push(Number.POSITIVE_INFINITY);
  return { columns: sorted, bounds, headerRow };
}

export type Word = { text: string; x0: number; x1: number; confidence: number };

/** Splits cells into words, using known word positions (OCR) or estimating them from the character offset. */
export function cellsToWords(cells: Cell[]): Word[] {
  const words: Word[] = [];
  for (const cell of cells) {
    const text = cell.text;
    if (cell.words && cell.words.map((w) => w.text).join(" ") === text.trim().split(/\s+/).join(" ")) {
      for (const w of cell.words) words.push({ text: w.text, x0: w.x0, x1: w.x1, confidence: cell.confidence });
      continue;
    }
    const charWidth = text.length > 0 ? (cell.x1 - cell.x0) / text.length : 0;
    const re = /\S+/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      words.push({
        text: m[0],
        x0: cell.x0 + m.index * charWidth,
        x1: cell.x0 + (m.index + m[0].length) * charWidth,
        confidence: cell.confidence,
      });
    }
  }
  return words;
}

/** A column as it actually appears in the data, with the field its header names. */
export type DataSpan = { x0: number; x1: number; field: ColumnField };

/**
 * Finds the columns from the data: the x ranges that hold text in table rows,
 * separated by gaps that no (or almost no) row crosses. Then names each range
 * after the header above it. Returns null when there's too little data.
 */
export function inferSpans(layout: ColumnLayout, sampleRows: Row[]): DataSpan[] | null {
  if (sampleRows.length === 0) return null;
  const cells = sampleRows.flatMap((r) => r.cells);
  const minX = Math.floor(Math.min(...cells.map((c) => c.x0), ...layout.columns.map((c) => c.x0)));
  const maxX = Math.ceil(Math.max(...cells.map((c) => c.x1), ...layout.columns.map((c) => c.x1)));
  const width = maxX - minX + 1;
  if (width <= 0 || width > 5000) return null;
  const coverage = new Array<number>(width).fill(0);
  for (const row of sampleRows) {
    const seen = new Uint8Array(width);
    for (const cell of row.cells) {
      for (let x = Math.max(0, Math.floor(cell.x0) - minX); x <= Math.min(width - 1, Math.ceil(cell.x1) - minX); x += 1) seen[x] = 1;
    }
    for (let x = 0; x < width; x += 1) coverage[x]! += seen[x]!;
  }
  // A column gap is a range no row crosses. When merged text bridges a gap, the
  // header-midpoint split below separates the columns again.
  const allowed = 0;
  const fontSize = median(sampleRows.map((r) => r.height)) || 8;
  const spans: { x0: number; x1: number }[] = [];
  let start = -1;
  for (let x = 0; x <= width; x += 1) {
    const covered = x < width && coverage[x]! > allowed;
    if (covered && start < 0) start = x;
    if (!covered && start >= 0) {
      spans.push({ x0: start + minX, x1: x - 1 + minX });
      start = -1;
    }
  }
  // Join spans separated by word-sized gaps.
  const joined: { x0: number; x1: number }[] = [];
  for (const span of spans) {
    const last = joined[joined.length - 1];
    if (last && span.x0 - last.x1 < fontSize * 0.45) last.x1 = span.x1;
    else joined.push({ ...span });
  }
  if (joined.length < 2) return null;

  // Name each data span after the header column(s) above it.
  const result: DataSpan[] = [];
  for (const span of joined) {
    const overlapOf = (c: Column) => Math.min(c.x1, span.x1) - Math.max(c.x0, span.x0);
    const touching = layout.columns.filter((c) => overlapOf(c) > 0);
    // A header counts as "above" a span when a good part of the shorter of the two overlaps.
    const overlapping = touching.filter((c) => overlapOf(c) >= 0.4 * Math.min(c.x1 - c.x0, span.x1 - span.x0));
    if (overlapping.length === 0 && touching.length > 0) {
      const best = touching.reduce((a, b) => (overlapOf(b) > overlapOf(a) ? b : a));
      result.push({ ...span, field: best.field });
    } else if (overlapping.length === 1) {
      result.push({ ...span, field: overlapping[0]!.field });
    } else if (overlapping.length > 1) {
      // Two header columns over one data span: split at the header midpoints.
      for (let i = 0; i < overlapping.length; i += 1) {
        const col = overlapping[i]!;
        const left = i === 0 ? span.x0 : (overlapping[i - 1]!.x1 + col.x0) / 2;
        const right = i === overlapping.length - 1 ? span.x1 : (col.x1 + overlapping[i + 1]!.x0) / 2;
        result.push({ x0: left, x1: right, field: col.field });
      }
    } else {
      // No header directly above: use the nearest header by its alignment edge.
      let bestField: ColumnField = "remarks";
      let bestDistance = Number.POSITIVE_INFINITY;
      for (const col of layout.columns) {
        const d = isNumericField(col.field) ? Math.abs(col.x1 - span.x1) : Math.abs(col.x0 - span.x0);
        if (d < bestDistance) {
          bestDistance = d;
          bestField = col.field;
        }
      }
      result.push({ ...span, field: bestDistance < fontSize * 4 ? bestField : "remarks" });
    }
  }
  // If a field appears on more than one span, keep it on the widest overlap and mark the rest as remarks,
  // except descriptions, which may legitimately be split by a gap.
  const seen = new Map<ColumnField, number>();
  result.forEach((span, i) => {
    if (span.field === "description" || span.field === "remarks") return;
    const prev = seen.get(span.field);
    if (prev === undefined) seen.set(span.field, i);
    else {
      const header = layout.columns.find((c) => c.field === span.field)!;
      const overlap = (s: DataSpan) => Math.min(header.x1, s.x1) - Math.max(header.x0, s.x0);
      if (overlap(span) > overlap(result[prev]!)) {
        result[prev]!.field = "remarks";
        seen.set(span.field, i);
      } else span.field = "remarks";
    }
  });
  return result;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)]!;
}

export type Assigned = Map<number, { text: string; confidence: number; x0: number; x1: number }>;

/** How well a piece of text fits a column's field: 2 = parses as that field, 0 = doesn't. */
function fitScore(field: ColumnField, text: string): number {
  const t = text.trim();
  if (!t) return 0;
  switch (field) {
    case "date":
    case "postDate":
      return parseDate(t, { referenceYear: 2000 }) ? 2 : 0;
    case "revenueCode":
      return normalizeRevenueCode(t) ? 2 : 0;
    case "code":
      return parseCode(t) ? 2 : 0;
    case "modifiers":
      return isModifierList(t) ? 2 : 0;
    case "units":
      return parseQuantity(t) !== null ? 2 : 0;
    case "description":
    case "remarks":
      return /[a-z]/i.test(t) ? 1 : 0;
    default:
      return isNumericField(field) && strongMoney(t) !== null ? 2 : 0;
  }
}

/** Assigns a row's cells to data spans, splitting cells that run across two spans. */
export function assignToSpans(cells: Cell[], spans: DataSpan[]): Assigned {
  const out: Assigned = new Map();
  const add = (i: number, piece: { text: string; confidence: number; x0: number; x1: number }) => {
    const prev = out.get(i);
    if (prev) {
      prev.text += ` ${piece.text}`;
      prev.confidence = Math.min(prev.confidence, piece.confidence);
      prev.x0 = Math.min(prev.x0, piece.x0);
      prev.x1 = Math.max(prev.x1, piece.x1);
    } else out.set(i, { ...piece });
  };
  const nearest = (x0: number, x1: number) => {
    let best = 0;
    let bestScore = Number.NEGATIVE_INFINITY;
    spans.forEach((s, i) => {
      const overlap = Math.min(x1, s.x1) - Math.max(x0, s.x0);
      const score = overlap > 0 ? overlap : -Math.min(Math.abs(x0 - s.x1), Math.abs(s.x0 - x1));
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    });
    return best;
  };
  for (const cell of cells) {
    const touching = spans.flatMap((s, i) => (Math.min(cell.x1, s.x1) - Math.max(cell.x0, s.x0) > 0.5 ? [i] : []));
    if (touching.length <= 1) {
      add(touching[0] ?? nearest(cell.x0, cell.x1), { text: cell.text, confidence: cell.confidence, x0: cell.x0, x1: cell.x1 });
      continue;
    }
    const words = cellsToWords([cell]);
    if (touching.length === 2 && words.length >= 2) {
      // Split where both halves read as the right kind of value ("Jul 20, 2026" | "76700").
      const [a, b] = touching as [number, number];
      let bestK = -1;
      let bestScore = -1;
      let bestDistance = Number.POSITIVE_INFINITY;
      const boundary = spans[a]!.x1;
      for (let k = 1; k < words.length; k += 1) {
        const left = words.slice(0, k).map((w) => w.text).join(" ");
        const right = words.slice(k).map((w) => w.text).join(" ");
        const score = fitScore(spans[a]!.field, left) + fitScore(spans[b]!.field, right);
        const distance = Math.abs(words[k]!.x0 - boundary);
        if (score > bestScore || (score === bestScore && distance < bestDistance)) {
          bestK = k;
          bestScore = score;
          bestDistance = distance;
        }
      }
      if (bestK > 0 && bestScore >= 3) {
        const left = words.slice(0, bestK);
        const right = words.slice(bestK);
        add(a, { text: left.map((w) => w.text).join(" "), confidence: cell.confidence, x0: left[0]!.x0, x1: left[left.length - 1]!.x1 });
        add(b, { text: right.map((w) => w.text).join(" "), confidence: cell.confidence, x0: right[0]!.x0, x1: right[right.length - 1]!.x1 });
        continue;
      }
    }
    for (const word of words) add(nearest(word.x0, word.x1), word);
  }
  return out;
}

/** Fallback when spans can't be inferred: assign by header regions. */
export function assignToColumns(cells: Cell[], layout: ColumnLayout): Assigned {
  const spans: DataSpan[] = layout.columns.map((c, i) => ({ x0: Math.max(layout.bounds[i]!, -1e6), x1: Math.min(layout.bounds[i + 1]!, 1e6), field: c.field }));
  return assignToSpans(cells, spans);
}
