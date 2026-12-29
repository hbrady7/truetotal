/**
 * Pulls positioned text out of a PDF with pdf.js. The pdf.js module is passed
 * in so the same code runs in the browser (worker build) and in Node (legacy build).
 */
import type { PageText, TextItem } from "./types";

/** The small part of the pdf.js API we use. */
export type PdfJsLike = {
  getDocument(params: Record<string, unknown>): { promise: Promise<PdfDocumentLike>; destroy(): Promise<void> };
};
type PdfDocumentLike = {
  numPages: number;
  getPage(n: number): Promise<PdfPageLike>;
  cleanup?(keepLoadedFonts?: boolean): Promise<unknown>;
};
type PdfPageLike = {
  getViewport(params: { scale: number }): { width: number; height: number; convertToViewportPoint(x: number, y: number): number[] };
  getTextContent(params?: Record<string, unknown>): Promise<{ items: unknown[] }>;
  render?(params: Record<string, unknown>): { promise: Promise<void> };
  cleanup?: () => void;
};

export type { PdfPageLike };

type RawItem = { str: string; transform: number[]; width: number; height: number; hasEOL?: boolean };

export type PdfTextResult = {
  pageCount: number;
  pages: PageText[];
  /** Pages with almost no text: scans or photos that need OCR. */
  pagesWithoutText: number[];
};

export const MAX_PDF_PAGES = 40;

export async function extractPdfText(
  pdfjs: PdfJsLike,
  data: Uint8Array,
  options: {
    maxPages?: number;
    extraParams?: Record<string, unknown>;
    /** Called while a page with no text layer is still open, so it can be rendered and read with OCR. */
    onPageWithoutText?: (page: PdfPageLike, pageNumber: number) => Promise<void>;
    /** Called for every page while it's open (to render it for the Claude reader). */
    onPage?: (page: PdfPageLike, pageNumber: number) => Promise<void>;
  } = {},
): Promise<PdfTextResult> {
  const task = pdfjs.getDocument({
    data,
    isEvalSupported: false,
    disableFontFace: true,
    useSystemFonts: false,
    ...options.extraParams,
  });
  const doc = await task.promise;
  const pages: PageText[] = [];
  const pagesWithoutText: number[] = [];
  const limit = Math.min(doc.numPages, options.maxPages ?? MAX_PDF_PAGES);
  try {
    for (let n = 1; n <= limit; n += 1) {
      const page = await doc.getPage(n);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const items: TextItem[] = [];
      let characters = 0;
      for (const raw of content.items as RawItem[]) {
        if (typeof raw.str !== "string" || raw.str.length === 0) continue;
        const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0] = raw.transform;
        const fontSize = Math.hypot(c, d) || Math.hypot(a, b) || raw.height || 10;
        const [vx = e, vy = f] = viewport.convertToViewportPoint(e, f);
        items.push({
          text: raw.str,
          x: vx,
          y: vy - fontSize * 0.8,
          width: raw.width,
          height: fontSize,
          confidence: 1,
        });
        characters += raw.str.trim().length;
      }
      if (characters < 20) {
        pagesWithoutText.push(n);
        await options.onPageWithoutText?.(page, n);
      }
      await options.onPage?.(page, n);
      pages.push({ page: n, width: viewport.width, height: viewport.height, items });
      page.cleanup?.();
    }
  } finally {
    // Destroying the loading task also frees the document and its worker.
    await task.destroy();
  }
  return { pageCount: doc.numPages, pages, pagesWithoutText };
}
