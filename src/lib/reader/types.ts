/**
 * Shared shapes for the on-device reader. Coordinates are in page units
 * (points for PDFs, pixels for images) with the origin at the top left.
 */

/** A run of text at a known position: a pdf.js text item or an OCR word. */
export type TextItem = {
  text: string;
  x: number;
  /** Top edge. */
  y: number;
  width: number;
  /** Roughly the font size. */
  height: number;
  /** 0–1. PDF text is 1; OCR words carry the engine's confidence. */
  confidence?: number;
  /** Where each word sits, when known (OCR phrases). Without it, word positions are estimated. */
  words?: WordBox[];
};

export type WordBox = { text: string; x0: number; x1: number };

export type PageText = {
  page: number;
  width: number;
  height: number;
  items: TextItem[];
  /** The text came from OCR (a photo or a scanned page), so OCR repairs apply. */
  ocr?: boolean;
};

/** Text that sits together on one row, separated from its neighbors by a column-sized gap. */
export type Cell = {
  text: string;
  x0: number;
  x1: number;
  top: number;
  bottom: number;
  height: number;
  confidence: number;
  words?: WordBox[];
};

export type Row = {
  page: number;
  /** Vertical center. */
  y: number;
  top: number;
  bottom: number;
  height: number;
  cells: Cell[];
  /** All cells joined with single spaces, for keyword matching. */
  text: string;
  /** From an OCR page. */
  ocr?: boolean;
};
