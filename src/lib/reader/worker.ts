/**
 * The on-device reader's Web Worker. Bills are read here, off the main thread,
 * and never leave the device. PDFs with a text layer are read directly; photos
 * and scanned pages are cleaned up and read with OCR.
 */
import * as pdfjs from "pdfjs-dist";
import type { CaseDocument } from "@/lib/model";
import { IMAGE_LONG_EDGE, IMAGE_QUALITY, MAX_IMAGE_BYTES, MAX_PAGES } from "@/lib/claude/limits";
import type { ReadRequest } from "@/lib/claude/requests";
import { checkPhoto, decodePhoto, pdfPageJpeg, photoJpeg, type RenderablePage, renderPdfPage, toBase64, UnsupportedImageError } from "./image";
import { readPages, rowsFromPages } from "./index";
import { pageFromOcr, photoQuality, type PhotoQuality, qualityNote } from "./ocr";
import { engineStarted, OCR_DOWNLOAD_MB, recognize } from "./ocr-engine";
import { extractPdfText, type PdfJsLike } from "./pdf";
import { preprocess, resizeGray } from "./preprocess";
import { textToPages } from "./text";
import type { PageText } from "./types";

type PageInput = ReadRequest["pages"][number];

/** Scanned pages beyond this are left for the person to type in, to keep reading under a few minutes. */
export const MAX_OCR_PAGES = 12;

export type WorkerRequest =
  | { id: string; type: "pdf"; name: string; data: ArrayBuffer }
  | { id: string; type: "text"; name: string; text: string }
  | { id: string; type: "photo-check"; photos: ArrayBuffer[] }
  /** Photos of one document, one page each. `priorPages` are pages already read, when adding a page. */
  | { id: string; type: "photos"; name: string; photos: ArrayBuffer[]; priorPages?: PageText[] }
  /** Gets pages ready to send to the Claude reader (only after the person chose it). */
  | { id: string; type: "prepare-claude"; source: "photos" | "pdf"; files: ArrayBuffer[] }
  /** Starts the worker ahead of time, so its code is cached for offline use. */
  | { id: string; type: "warm" };

export type ReadErrorCode = "unreadable" | "encrypted" | "too_large" | "failed" | "unsupported_image";

export type WorkerResponse =
  | { id: string; type: "progress"; message: string }
  | { id: string; type: "result"; document: CaseDocument; pagesWithoutText: number[]; photoPages?: PageText[] }
  | { id: string; type: "quality"; quality: PhotoQuality[] }
  | { id: string; type: "prepared"; pages: PageInput[]; pageCount: number }
  | { id: string; type: "warmed"; pdfjsBase: string; urls: string[] }
  | { id: string; type: "error"; code: ReadErrorCode; message: string };

// Absolute URLs: inside a worker there is no document to resolve relative paths against.
const ASSET_BASE = new URL(`/pdfjs/${pdfjs.version}/`, self.location.origin).href;
pdfjs.GlobalWorkerOptions.workerSrc = `${ASSET_BASE}pdf.worker.min.mjs`;
// pdf.js decides whether its worker may fetch fonts itself by looking at `document`, which doesn't
// exist in this worker, so say so. Without it, Safari (where pdf.js runs in this thread instead of
// its own worker) can't load the standard fonts it needs to draw scanned pages for OCR.
const PDF_PARAMS = {
  standardFontDataUrl: `${ASSET_BASE}standard_fonts/`,
  wasmUrl: `${ASSET_BASE}wasm/`,
  useWorkerFetch: true,
  enableXfa: false,
};

const scope = self as unknown as {
  postMessage(message: WorkerResponse): void;
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
};

function post(message: WorkerResponse) {
  scope.postMessage(message);
}

function percent(fraction: number) {
  return `${Math.round(Math.max(0, Math.min(1, fraction)) * 100)}%`;
}

/** Says the first OCR run downloads the engine, so a pause isn't mistaken for a freeze. */
function loadingNote(): string {
  return engineStarted() ? "" : ` (first time: loading the photo reader, about ${OCR_DOWNLOAD_MB} MB)`;
}

async function readPdf(id: string, name: string, data: ArrayBuffer) {
  post({ id, type: "progress", message: "Opening the PDF" });
  const ocrPages = new Map<number, PageText>();
  const skipped: number[] = [];
  const result = await extractPdfText(pdfjs as unknown as PdfJsLike, new Uint8Array(data), {
    extraParams: PDF_PARAMS,
    onPageWithoutText: async (page, n) => {
      if (ocrPages.size >= MAX_OCR_PAGES || !page.render) {
        skipped.push(n);
        return;
      }
      post({ id, type: "progress", message: `Page ${n} is a scan. Reading it from the image${loadingNote()}` });
      const image = preprocess(await renderPdfPage(page as unknown as RenderablePage));
      const blocks = await recognize(image, (f) => post({ id, type: "progress", message: `Reading scanned page ${n} (${percent(f)})` }));
      ocrPages.set(n, pageFromOcr(blocks, n, image.width, image.height));
    },
  });
  post({ id, type: "progress", message: `Reading ${result.pageCount} ${result.pageCount === 1 ? "page" : "pages"}` });
  const pages = result.pages.map((p) => ocrPages.get(p.page) ?? p);
  const notes: string[] = [];
  if (ocrPages.size > 0) {
    const list = [...ocrPages.keys()];
    notes.push(
      ocrPages.size === result.pages.length
        ? "This PDF is a scan, so we read it from the page images. Check each line against your bill."
        : `Page${list.length > 1 ? "s" : ""} ${list.join(", ")} ${list.length > 1 ? "were scans" : "was a scan"}, so we read ${list.length > 1 ? "them" : "it"} from the image. Check those lines against your bill.`,
    );
  }
  if (skipped.length > 0) {
    notes.push(`We didn't read page${skipped.length > 1 ? "s" : ""} ${skipped.join(", ")} (scanned). Add any charges from ${skipped.length > 1 ? "them" : "it"} by hand.`);
  }
  const document = readPages(pages, {
    name,
    source: ocrPages.size > 0 ? "pdf-ocr" : "pdf-text",
    pageCount: result.pageCount,
    notes,
  });
  post({ id, type: "result", document, pagesWithoutText: skipped });
}

async function readPhotos(id: string, name: string, photos: ArrayBuffer[], priorPages: PageText[]) {
  const pages = [...priorPages];
  const notes: string[] = [];
  for (const [index, photo] of photos.entries()) {
    const n = pages.length + 1;
    const label = photos.length > 1 ? `photo ${index + 1} of ${photos.length}` : "the photo";
    post({ id, type: "progress", message: `Getting ${label} ready` });
    const raw = await decodePhoto(photo);
    const long = Math.max(raw.width, raw.height);
    const sample = resizeGray(raw, Math.round((raw.width * 1200) / long), Math.round((raw.height * 1200) / long));
    const note = qualityNote(n, photoQuality(sample.data, sample.width, sample.height));
    if (note) notes.push(note);
    const image = preprocess(raw);
    post({ id, type: "progress", message: `Reading ${label}${loadingNote()}` });
    const blocks = await recognize(image, (f) => post({ id, type: "progress", message: `Reading ${label} (${percent(f)})` }));
    pages.push(pageFromOcr(blocks, n, image.width, image.height));
  }
  post({ id, type: "progress", message: "Putting the lines together" });
  const document = readPages(pages, {
    name,
    source: "image-ocr",
    pageCount: pages.length,
    notes: ["We read this from a photo. Check each line against your bill, especially lines marked \"Check this\".", ...notes],
  });
  post({ id, type: "result", document, pagesWithoutText: [], photoPages: pages });
}

/** The PDF's text, row by row, with cells separated by " | ", one entry per page. */
function textOfPages(pages: PageText[]): string[] {
  const rows = rowsFromPages(pages);
  return pages.map((p) =>
    rows
      .filter((r) => r.page === p.page)
      .map((r) => r.cells.map((c) => c.text).join(" | "))
      .join("\n"),
  );
}

/**
 * Pages for the Claude reader: a text-layer PDF as its text; photos and scans
 * as JPEGs, shrunk until they fit the request limit together.
 */
async function prepareForClaude(id: string, source: "photos" | "pdf", files: ArrayBuffer[]) {
  post({ id, type: "progress", message: "Getting the pages ready" });
  if (source === "pdf") {
    const data = files[0]!;
    const result = await extractPdfText(pdfjs as unknown as PdfJsLike, new Uint8Array(data.slice(0)), {
      maxPages: MAX_PAGES,
      extraParams: PDF_PARAMS,
    });
    if (result.pagesWithoutText.length === 0) {
      const pages: PageInput[] = textOfPages(result.pages).map((text) => ({ type: "text", text: text.slice(0, 60_000) }));
      post({ id, type: "prepared", pages, pageCount: result.pageCount });
      return;
    }
    for (const [longEdge, quality] of [[IMAGE_LONG_EDGE, IMAGE_QUALITY], [1300, 0.7], [1100, 0.6]] as const) {
      const images: Uint8Array[] = [];
      await extractPdfText(pdfjs as unknown as PdfJsLike, new Uint8Array(data.slice(0)), {
        maxPages: MAX_PAGES,
        extraParams: PDF_PARAMS,
        onPage: async (page) => {
          images.push(await pdfPageJpeg(page as unknown as RenderablePage, longEdge, quality));
        },
      });
      if (images.reduce((s, b) => s + b.length, 0) * 1.34 <= MAX_IMAGE_BYTES) {
        post({ id, type: "prepared", pages: images.map((b) => ({ type: "image", mediaType: "image/jpeg", data: toBase64(b) })), pageCount: result.pageCount });
        return;
      }
    }
    throw new UnsupportedImageError("Too large for the Claude reader");
  }
  for (const [longEdge, quality] of [[IMAGE_LONG_EDGE, IMAGE_QUALITY], [1300, 0.7], [1100, 0.6]] as const) {
    const images: Uint8Array[] = [];
    for (const photo of files.slice(0, MAX_PAGES)) images.push(await photoJpeg(photo, longEdge, quality));
    if (images.reduce((s, b) => s + b.length, 0) * 1.34 <= MAX_IMAGE_BYTES) {
      post({ id, type: "prepared", pages: images.map((b) => ({ type: "image", mediaType: "image/jpeg", data: toBase64(b) })), pageCount: files.length });
      return;
    }
  }
  throw new UnsupportedImageError("Too large for the Claude reader");
}

scope.onmessage = async (event) => {
  const request = event.data;
  try {
    if (request.type === "warm") {
      // The files this worker loaded (its own code), so the service worker can keep them for offline use.
      const urls = [self.location.href, ...performance.getEntriesByType("resource").map((e) => e.name)].filter((u) => {
        const url = new URL(u);
        return url.origin === self.location.origin && url.pathname.startsWith("/_next/static/");
      });
      post({ id: request.id, type: "warmed", pdfjsBase: ASSET_BASE, urls: [...new Set(urls)] });
    } else if (request.type === "text") {
      post({ id: request.id, type: "progress", message: "Reading the text you pasted" });
      const document = readPages(textToPages(request.text), { name: request.name, source: "paste" });
      post({ id: request.id, type: "result", document, pagesWithoutText: [] });
    } else if (request.type === "photo-check") {
      const quality = [];
      for (const photo of request.photos) quality.push(await checkPhoto(photo));
      post({ id: request.id, type: "quality", quality });
    } else if (request.type === "photos") {
      await readPhotos(request.id, request.name, request.photos, request.priorPages ?? []);
    } else if (request.type === "prepare-claude") {
      await prepareForClaude(request.id, request.source, request.files);
    } else {
      await readPdf(request.id, request.name, request.data);
    }
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    if (error instanceof UnsupportedImageError) {
      post({
        id: request.id,
        type: "error",
        code: "unsupported_image",
        message: "We couldn't open this photo. Try a JPEG or PNG. On an iPhone, a screenshot of the photo works too.",
      });
    } else if (name === "PasswordException") {
      post({ id: request.id, type: "error", code: "encrypted", message: "This PDF is protected with a password, so we can't open it." });
    } else if (name === "InvalidPDFException" || name === "MissingPDFException") {
      post({ id: request.id, type: "error", code: "unreadable", message: "This file doesn't seem to be a PDF we can open." });
    } else {
      post({ id: request.id, type: "error", code: "failed", message: "Something went wrong while reading this file." });
    }
  }
};
