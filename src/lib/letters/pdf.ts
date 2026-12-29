/**
 * PDFs made in the browser for letters and the findings report. Uses the
 * standard PDF fonts, so nothing is downloaded and nothing leaves the device.
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";

/** The standard fonts only cover Windows-1252; swap the few characters we use that fall outside it. */
const REPLACEMENTS: Record<string, string> = { "≤": "<=", "≥": ">=", "×": "x", "−": "-", "→": "->", "✓": "", " ": " ", " ": " ", " ": " " };
const WIN_1252_EXTRA = new Set([..."€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ"]);

export function toWinAnsi(text: string): string {
  let out = "";
  for (const ch of text) {
    const replacement = REPLACEMENTS[ch];
    if (replacement !== undefined) out += replacement;
    else {
      const code = ch.codePointAt(0)!;
      out += (code >= 0x20 && code < 0x7f) || (code >= 0xa0 && code <= 0xff) || ch === "\n" || WIN_1252_EXTRA.has(ch) ? ch : "?";
    }
  }
  return out;
}

export type PdfBlock = { text: string; style?: "title" | "heading" | "body" | "small" };

const SIZES = { title: 16, heading: 12.5, body: 11, small: 9 } as const;

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  if (!text.trim()) return [""];
  const lines: string[] = [];
  const indent = /^(\s*(?:[-•]|\d+\.)\s+)/.exec(text)?.[1] ?? "";
  let current = "";
  for (const word of text.split(/(\s+)/).filter((w) => w.length > 0)) {
    const candidate = current + word;
    if (font.widthOfTextAtSize(candidate.trimEnd(), size) <= width || !current.trim()) current = candidate;
    else {
      lines.push(current.trimEnd());
      // Wrapped list items line up under the text, not the bullet.
      current = " ".repeat(indent.length) + word.trimStart();
    }
  }
  if (current.trim()) lines.push(current.trimEnd());
  return lines;
}

export async function renderPdf(blocks: PdfBlock[], options: { title: string; footer?: string }): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(toWinAnsi(options.title));
  pdf.setCreator("TrueTotal");
  pdf.setProducer("TrueTotal (made in your browser)");
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const W = 612;
  const H = 792;
  const margin = 72;
  const width = W - margin * 2;
  const bottom = margin + 18;
  let page = pdf.addPage([W, H]);
  let y = H - margin;
  const ink = rgb(0.09, 0.14, 0.16);

  for (const block of blocks) {
    const style = block.style ?? "body";
    const size = SIZES[style];
    const font = style === "title" || style === "heading" ? bold : regular;
    const leading = size * 1.38;
    if (style === "heading" && y < H - margin) y -= size * 0.6;
    for (const paragraph of toWinAnsi(block.text).split("\n")) {
      for (const line of wrap(paragraph, font, size, width)) {
        if (y - leading < bottom) {
          page = pdf.addPage([W, H]);
          y = H - margin;
        }
        y -= leading;
        if (line) page.drawText(line, { x: margin, y, size, font, color: ink });
      }
    }
    if (style === "title") y -= size * 0.5;
  }

  const pages = pdf.getPages();
  pages.forEach((p, i) => {
    const footer = toWinAnsi(`${options.footer ? `${options.footer}   ` : ""}Page ${i + 1} of ${pages.length}`);
    p.drawText(footer, { x: margin, y: margin - 30, size: 8, font: regular, color: rgb(0.35, 0.4, 0.42) });
  });
  return pdf.save();
}

/** A letter: the rendered text, one paragraph per line. */
export function letterPdf(title: string, text: string): Promise<Uint8Array> {
  return renderPdf([{ text, style: "body" }], { title });
}

/** Starts a download of bytes as a file, in the browser. */
export function downloadBytes(bytes: Uint8Array | string, fileName: string, type: string) {
  const blob = new Blob([bytes as BlobPart], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
