/**
 * Turns pasted text (from an online billing portal, an email or a spreadsheet)
 * into positioned rows so the same reader can parse it. Tabs and runs of two
 * or more spaces mark column breaks.
 */
import type { PageText, TextItem } from "./types";

const CHAR_WIDTH = 6;
const LINE_HEIGHT = 14;
const FONT_SIZE = 10;

const TAB_COLUMN_WIDTH = 180;

export function textToPages(text: string): PageText[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n").slice(0, 2000);
  const items: TextItem[] = [];
  // Copied from a spreadsheet or web table: columns are defined by tab order, not position.
  const tabbed = lines.filter((l) => l.includes("\t")).length >= 2;
  lines.forEach((raw, row) => {
    if (tabbed && raw.includes("\t")) {
      raw.split("\t").forEach((field, column) => {
        const t = field.trim();
        if (!t) return;
        items.push({
          text: t,
          x: column * TAB_COLUMN_WIDTH,
          y: row * LINE_HEIGHT,
          width: Math.min(t.length * CHAR_WIDTH, TAB_COLUMN_WIDTH * 0.8),
          height: FONT_SIZE,
          confidence: 1,
        });
      });
      return;
    }
    // Expand tabs to the next 8-character stop and make them a clear column gap.
    let line = "";
    for (const ch of raw) {
      if (ch === "\t") {
        line += "  ";
        line += " ".repeat((8 - (line.length % 8)) % 8);
      } else line += ch;
    }
    const re = /\S+(?: \S+)*/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(line)) !== null) {
      items.push({
        text: m[0],
        x: m.index * CHAR_WIDTH,
        y: row * LINE_HEIGHT,
        width: m[0].length * CHAR_WIDTH,
        height: FONT_SIZE,
        confidence: 1,
      });
    }
  });
  const width = Math.max(612, ...items.map((i) => i.x + i.width));
  return [{ page: 1, width, height: Math.max(792, lines.length * LINE_HEIGHT), items }];
}
