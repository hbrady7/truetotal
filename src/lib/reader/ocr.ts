/**
 * Turns OCR output (words with boxes and confidence) into the positioned text
 * the rest of the reader uses, and checks whether a photo is good enough to read.
 * Pure TypeScript: the same code runs in the browser and in the Node evals.
 */
import { repairNumberWord, repairUnitWord } from "./ocr-repair";
import type { PageText, TextItem, WordBox } from "./types";

type Box = { x0: number; y0: number; x1: number; y1: number };
export type OcrWord = { text: string; confidence: number; bbox: Box };
export type OcrLine = { words: OcrWord[] };
export type OcrBlock = { paragraphs: { lines: OcrLine[] }[] };

/** Below this confidence (0–100), a word is treated as a guess and its cell is highlighted for review. */
export const LOW_WORD_CONFIDENCE = 80;

/**
 * Words closer than this many line heights belong to one phrase. OCR boxes hug
 * the ink, so the space between words depends on the font: about a third of a
 * line height in most fonts, but almost a full one in fixed-width fonts. So the
 * limit is set per page from its own typical word space, between these bounds.
 */
export const PHRASE_GAP_MIN = 0.85;
export const PHRASE_GAP_MAX = 1.9;

/** The page's word space (a low percentile of the gaps between neighbors on a line), as a phrase limit. */
export function phraseGapFor(blocks: OcrBlock[]): number {
  const ratios: number[] = [];
  for (const block of blocks) {
    for (const paragraph of block.paragraphs) {
      for (const line of paragraph.lines) {
        const words = [...line.words].filter((w) => w.confidence >= 60).sort((a, b) => a.bbox.x0 - b.bbox.x0);
        if (words.length < 2) continue;
        const height = Math.max(1, median(words.map((w) => w.bbox.y1 - w.bbox.y0)));
        for (let i = 1; i < words.length; i += 1) {
          const gap = words[i]!.bbox.x0 - words[i - 1]!.bbox.x1;
          if (gap > 0) ratios.push(gap / height);
        }
      }
    }
  }
  if (ratios.length < 8) return PHRASE_GAP_MIN;
  ratios.sort((a, b) => a - b);
  const wordSpace = ratios[Math.floor(ratios.length * 0.2)]!;
  return Math.max(PHRASE_GAP_MIN, Math.min(PHRASE_GAP_MAX, wordSpace * 2.2));
}

/** A whole OCR line below this average confidence (0–100) is noise: shading, a logo, a crease or a photo of the desk. */
export const NOISE_LINE_CONFIDENCE = 35;

/** Word boxes for one OCR word (a repair can't add spaces, but keep it general). */
function boxes(text: string, bbox: Box): WordBox[] {
  const parts = text.split(" ");
  if (parts.length === 1) return [{ text, x0: bbox.x0, x1: bbox.x1 }];
  const charWidth = (bbox.x1 - bbox.x0) / Math.max(1, text.length);
  let offset = 0;
  return parts.map((p) => {
    const box = { text: p, x0: bbox.x0 + offset * charWidth, x1: bbox.x0 + (offset + p.length) * charWidth };
    offset += p.length + 1;
    return box;
  });
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

function averageConfidence(words: OcrWord[]): number {
  const total = words.reduce((sum, w) => sum + w.text.trim().length, 0);
  return words.reduce((sum, w) => sum + w.confidence * w.text.trim().length, 0) / Math.max(1, total);
}

/**
 * OCR confidence (0–100) on the 0–1 scale the reader uses: a clear word (90+) counts as fully
 * trusted, and anything less falls under the 0.8 review line, because a misread digit costs money.
 */
function wordConfidence(ocr: number, repaired: boolean): number {
  const scaled = ocr >= 90 ? 1 : Math.max(0, (ocr - 10) / 100);
  return Math.min(repaired ? 0.7 : 1, scaled);
}

/**
 * The area where the confident text sits. Doubtful words well outside it are
 * specks on the desk or the paper's edge, not part of the bill.
 */
function textRegion(blocks: OcrBlock[]): { x0: number; x1: number; y0: number; y1: number } | null {
  const good = blocks.flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words))).filter((w) => w.confidence >= 85 && w.text.trim().length >= 2);
  if (good.length < 10) return null;
  const pick = (values: number[], q: number) => [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * q))]!;
  const margin = 2 * median(good.map((w) => w.bbox.y1 - w.bbox.y0));
  return {
    x0: pick(good.map((w) => w.bbox.x0), 0.01) - margin,
    x1: pick(good.map((w) => w.bbox.x1), 0.99) + margin,
    y0: pick(good.map((w) => w.bbox.y0), 0.01) - margin,
    y1: pick(good.map((w) => w.bbox.y1), 0.99) + margin,
  };
}

/** Words below this confidence (0–100) are dropped when they sit outside the text region. */
export const STRAY_WORD_CONFIDENCE = 75;

export function pageFromOcr(blocks: OcrBlock[] | null | undefined, page: number, width: number, height: number): PageText {
  const items: TextItem[] = [];
  const region = textRegion(blocks ?? []);
  const phraseGap = phraseGapFor(blocks ?? []);
  const stray = (w: OcrWord) =>
    region !== null && w.confidence < STRAY_WORD_CONFIDENCE && (w.bbox.x1 < region.x0 || w.bbox.x0 > region.x1 || w.bbox.y1 < region.y0 || w.bbox.y0 > region.y1);
  for (const block of blocks ?? []) {
    for (const paragraph of block.paragraphs) {
      for (const line of paragraph.lines) {
        if (line.words.length === 0 || averageConfidence(line.words) < NOISE_LINE_CONFIDENCE) continue;
        // Give every word the line's typical top and height, so short words ("a", "-") line up with
        // their neighbors. Medians, because OCR sometimes draws one word's box much too tall.
        const lineTop = median(line.words.map((w) => w.bbox.y0));
        const lineHeight = Math.max(1, median(line.words.map((w) => w.bbox.y1 - w.bbox.y0)));
        let phrase: (TextItem & { x1: number; words: WordBox[]; parts: { length: number; confidence: number }[] }) | null = null;
        const flush = () => {
          if (!phrase) return;
          const { x1, parts, ...item } = phrase;
          const total = parts.reduce((sum, p) => sum + p.length, 0);
          const average = parts.reduce((sum, p) => sum + p.confidence * p.length, 0) / Math.max(1, total);
          // One doubtful word makes the whole phrase doubtful, without dragging a long phrase to zero.
          const lowest = Math.min(...parts.map((p) => p.confidence));
          items.push({ ...item, width: Math.max(1, x1 - item.x), confidence: Math.min(average, lowest + 0.25) });
          phrase = null;
        };
        for (const word of [...line.words].sort((a, b) => a.bbox.x0 - b.bbox.x0)) {
          const raw = word.text.trim();
          if (!raw || stray(word)) continue;
          // A lone "|" after a word is the letter I ("TROPONIN |").
          const text: string = raw === "|" && phrase && /[A-Za-z]$/.test(phrase.text) ? "I" : repairUnitWord(repairNumberWord(raw));
          // OCR sometimes returns lone marks from lines, specks and table rules.
          if (/^[|_~`'"‘’“”.,:;!¡-]+$/.test(text) && word.confidence < LOW_WORD_CONFIDENCE) continue;
          const part = { length: text.length, confidence: wordConfidence(word.confidence, text !== raw) };
          if (phrase && word.bbox.x0 - phrase.x1 <= phraseGap * lineHeight) {
            phrase.text += ` ${text}`;
            phrase.x1 = Math.max(phrase.x1, word.bbox.x1);
            phrase.words.push(...boxes(text, word.bbox));
            phrase.parts.push(part);
            continue;
          }
          flush();
          phrase = { text, x: word.bbox.x0, y: lineTop, width: 0, height: lineHeight, confidence: 1, x1: word.bbox.x1, words: boxes(text, word.bbox), parts: [part] };
        }
        flush();
      }
    }
  }
  return { page, width, height, items, ocr: true };
}

export type PhotoQuality = {
  /** Average brightness, 0 (black) to 255 (white). */
  brightness: number;
  /**
   * Fine detail relative to overall contrast (variance of the Laplacian over the
   * variance of the pixels): low means blurry, whatever the lighting or how much text.
   */
  sharpness: number;
  tooDark: boolean;
  blurry: boolean;
};

/** Measured on the photo scaled to 1,200 pixels on its long edge (see image.ts). */
export const TOO_DARK = 90;
export const TOO_BLURRY = 0.1;

/** Measures brightness and sharpness from a grayscale image (one byte per pixel). */
export function photoQuality(gray: ArrayLike<number>, width: number, height: number): PhotoQuality {
  let sum = 0;
  let sumSq = 0;
  for (let i = 0; i < gray.length; i += 1) {
    sum += gray[i]!;
    sumSq += gray[i]! * gray[i]!;
  }
  const brightness = gray.length ? sum / gray.length : 0;
  const variance = gray.length ? sumSq / gray.length - brightness * brightness : 0;
  let lapSum = 0;
  let lapSq = 0;
  let count = 0;
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = y * width + x;
      const lap = 4 * gray[i]! - gray[i - 1]! - gray[i + 1]! - gray[i - width]! - gray[i + width]!;
      lapSum += lap;
      lapSq += lap * lap;
      count += 1;
    }
  }
  const mean = count ? lapSum / count : 0;
  const sharpness = count ? (lapSq / count - mean * mean) / Math.max(1, variance) : 0;
  return { brightness, sharpness, tooDark: brightness < TOO_DARK, blurry: sharpness < TOO_BLURRY };
}

/** Converts RGBA pixels to grayscale (Rec. 601 luma). */
export function toGray(rgba: ArrayLike<number>): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba.length / 4);
  for (let i = 0, j = 0; i < rgba.length; i += 4, j += 1) out[j] = 0.299 * rgba[i]! + 0.587 * rgba[i + 1]! + 0.114 * rgba[i + 2]!;
  return out;
}

/** A plain-English note about a photo that may read badly. */
export function qualityNote(page: number, q: PhotoQuality): string | null {
  if (!q.tooDark && !q.blurry) return null;
  const problem = q.tooDark && q.blurry ? "dark and blurry" : q.tooDark ? "dark" : "blurry";
  return `Photo ${page} looks ${problem}, so some lines may be wrong. For best results, retake it flat, in bright light, with all four corners showing.`;
}
