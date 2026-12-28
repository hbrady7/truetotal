/**
 * The on-device reader's Web Worker. Bills are read here, off the main thread,
 * and never leave the device.
 */
import * as pdfjs from "pdfjs-dist";
import type { CaseDocument } from "@/lib/model";
import { readPages } from "./index";
import { extractPdfText, type PdfJsLike } from "./pdf";
import { textToPages } from "./text";

export type WorkerRequest =
  | { id: string; type: "pdf"; name: string; data: ArrayBuffer }
  | { id: string; type: "text"; name: string; text: string };

export type WorkerResponse =
  | { id: string; type: "progress"; message: string }
  | { id: string; type: "result"; document: CaseDocument; pagesWithoutText: number[] }
  | { id: string; type: "error"; code: "unreadable" | "encrypted" | "too_large" | "failed"; message: string };

// Absolute URLs: inside a worker there is no document to resolve relative paths against.
const ASSET_BASE = new URL(`/pdfjs/${pdfjs.version}/`, self.location.origin).href;
pdfjs.GlobalWorkerOptions.workerSrc = `${ASSET_BASE}pdf.worker.min.mjs`;

const scope = self as unknown as {
  postMessage(message: WorkerResponse): void;
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
};

function post(message: WorkerResponse) {
  scope.postMessage(message);
}

scope.onmessage = async (event) => {
  const request = event.data;
  try {
    if (request.type === "text") {
      post({ id: request.id, type: "progress", message: "Reading the text you pasted" });
      const document = readPages(textToPages(request.text), { name: request.name, source: "paste" });
      post({ id: request.id, type: "result", document, pagesWithoutText: [] });
      return;
    }
    post({ id: request.id, type: "progress", message: "Opening the PDF" });
    const result = await extractPdfText(pdfjs as unknown as PdfJsLike, new Uint8Array(request.data), {
      extraParams: {
        standardFontDataUrl: `${ASSET_BASE}standard_fonts/`,
        wasmUrl: `${ASSET_BASE}wasm/`,
        enableXfa: false,
      },
    });
    post({ id: request.id, type: "progress", message: `Reading ${result.pageCount} ${result.pageCount === 1 ? "page" : "pages"}` });
    const notes: string[] = [];
    if (result.pagesWithoutText.length > 0) {
      notes.push(
        result.pagesWithoutText.length === result.pages.length
          ? "This PDF is a scan or photo, so it has no text we can read directly."
          : `Page${result.pagesWithoutText.length > 1 ? "s" : ""} ${result.pagesWithoutText.join(", ")} looked like a scan, so we couldn't read ${result.pagesWithoutText.length > 1 ? "them" : "it"} directly.`,
      );
    }
    const document = readPages(result.pages, {
      name: request.name,
      source: "pdf-text",
      pageCount: result.pageCount,
      notes,
    });
    post({ id: request.id, type: "result", document, pagesWithoutText: result.pagesWithoutText });
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    if (name === "PasswordException") {
      post({ id: request.id, type: "error", code: "encrypted", message: "This PDF is protected with a password, so we can't open it." });
    } else if (name === "InvalidPDFException" || name === "MissingPDFException") {
      post({ id: request.id, type: "error", code: "unreadable", message: "This file doesn't seem to be a PDF we can open." });
    } else {
      post({ id: request.id, type: "error", code: "failed", message: "Something went wrong while reading this file." });
    }
  }
};
