/**
 * Rebuilds rows and cells from positioned text. Works the same for PDF text
 * items and OCR words.
 */
import type { Cell, PageText, Row, TextItem } from "./types";

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/**
 * Splits items whose text contains runs of 2+ spaces (common with fixed-width
 * fonts) into separate items, estimating each piece's position.
 */
function splitSpacedItems(items: TextItem[]): TextItem[] {
  const out: TextItem[] = [];
  for (const item of items) {
    if (!/\S {2,}\S/.test(item.text)) {
      out.push(item);
      continue;
    }
    const charWidth = item.text.length > 0 ? item.width / item.text.length : 0;
    const re = /\S+(?: \S+)*/g;
    let match: RegExpExecArray | null;
    while ((match = re.exec(item.text)) !== null) {
      out.push({
        ...item,
        text: match[0],
        x: item.x + match.index * charWidth,
        width: match[0].length * charWidth,
      });
    }
  }
  return out;
}

/** Groups items into rows by vertical position, then joins nearby items into cells. */
export function buildRows(page: PageText): Row[] {
  const items = splitSpacedItems(page.items)
    .map((item) => ({ ...item, text: item.text.replace(/\s+/g, " ") }))
    .filter((item) => item.text.trim().length > 0 && item.height > 0);
  if (items.length === 0) return [];

  const typical = median(items.map((i) => i.height)) || 10;
  const sorted = [...items].sort((a, b) => a.y + a.height / 2 - (b.y + b.height / 2) || a.x - b.x);

  const groups: TextItem[][] = [];
  let current: TextItem[] = [];
  let currentCenter = 0;
  for (const item of sorted) {
    const center = item.y + item.height / 2;
    const tolerance = 0.45 * Math.min(item.height, typical);
    if (current.length > 0 && Math.abs(center - currentCenter) > tolerance) {
      groups.push(current);
      current = [];
    }
    current.push(item);
    currentCenter = current.reduce((sum, i) => sum + i.y + i.height / 2, 0) / current.length;
  }
  if (current.length > 0) groups.push(current);

  return groups.map((group) => (page.ocr ? { ...toRow(page.page, group), ocr: true } : toRow(page.page, group)));
}

function toRow(page: number, group: TextItem[]): Row {
  const items = [...group].sort((a, b) => a.x - b.x);
  const height = median(items.map((i) => i.height));
  const cells: Cell[] = [];
  let cell: Cell | null = null;
  let weightedConfidence = 0;
  let weight = 0;

  const flush = () => {
    if (cell) {
      cell.text = cell.text.trim();
      cell.confidence = weight > 0 ? weightedConfidence / weight : 1;
      if (cell.text) cells.push(cell);
    }
    cell = null;
    weightedConfidence = 0;
    weight = 0;
  };

  for (const item of items) {
    const x1 = item.x + item.width;
    const text = item.text;
    if (cell) {
      const gap = item.x - (cell as Cell).x1;
      // A word space is about a quarter of the font size (0.6 in fixed-width fonts);
      // column gaps are wider. Cells merged by mistake are split again by column.
      if (gap > 0.85 * height) {
        flush();
      } else {
        const needsSpace = gap > 0.12 * height && !(cell as Cell).text.endsWith(" ") && !text.startsWith(" ");
        (cell as Cell).text += (needsSpace ? " " : "") + text;
        (cell as Cell).words = (cell as Cell).words && item.words ? [...(cell as Cell).words!, ...item.words] : undefined;
        (cell as Cell).x1 = Math.max((cell as Cell).x1, x1);
        (cell as Cell).top = Math.min((cell as Cell).top, item.y);
        (cell as Cell).bottom = Math.max((cell as Cell).bottom, item.y + item.height);
      }
    }
    if (!cell) {
      cell = {
        text,
        x0: item.x,
        x1,
        top: item.y,
        bottom: item.y + item.height,
        height: item.height,
        confidence: 1,
        words: item.words,
      };
    }
    const w = Math.max(1, text.trim().length);
    weightedConfidence += (item.confidence ?? 1) * w;
    weight += w;
  }
  flush();

  const top = Math.min(...items.map((i) => i.y));
  const bottom = Math.max(...items.map((i) => i.y + i.height));
  return {
    page,
    y: (top + bottom) / 2,
    top,
    bottom,
    height,
    cells,
    text: cells.map((c) => c.text).join(" "),
  };
}
