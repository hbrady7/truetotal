/**
 * Main-thread side of the on-device reader. Starts the worker on first use and
 * keeps everything on the device.
 */
import type { ReadRequest } from "@/lib/claude/requests";
import type { CaseDocument } from "@/lib/model";
import type { PhotoQuality } from "./ocr";
import type { PageText } from "./types";
import type { ReadErrorCode, WorkerRequest, WorkerResponse } from "./worker";

export const MAX_PDF_BYTES = 30 * 1024 * 1024;
export const MAX_PHOTO_BYTES = 40 * 1024 * 1024;

export type ReadResult = { document: CaseDocument; pagesWithoutText: number[]; photoPages?: PageText[] };
export type { Job };

export class ReadError extends Error {
  constructor(
    public code: ReadErrorCode | "cancelled" | "unsupported",
    message: string,
  ) {
    super(message);
  }
}

let worker: Worker | null = null;

function getWorker(): Worker {
  if (!worker) worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module", name: "truetotal-reader" });
  return worker;
}

function stopWorker() {
  worker?.terminate();
  worker = null;
}

let counter = 0;

type WithoutId<T> = T extends unknown ? Omit<T, "id"> : never;
type Finished = Extract<WorkerResponse, { type: "result" | "quality" | "prepared" }>;
type Job<T> = { promise: Promise<T>; cancel(): void };

function run<T>(request: WithoutId<WorkerRequest>, transfer: Transferable[], onProgress: (message: string) => void, pick: (message: Finished) => T): Job<T> {
  const id = `read-${Date.now()}-${(counter += 1)}`;
  const w = getWorker();
  let settle: { resolve: (r: T) => void; reject: (e: ReadError) => void } | null = null;
  const promise = new Promise<T>((resolve, reject) => {
    settle = { resolve, reject };
  });
  const onMessage = (event: MessageEvent<WorkerResponse>) => {
    const message = event.data;
    if (message.id !== id) return;
    if (message.type === "progress") onProgress(message.message);
    else {
      w.removeEventListener("message", onMessage);
      if (message.type === "error") settle?.reject(new ReadError(message.code, message.message));
      else settle?.resolve(pick(message));
    }
  };
  const onError = () => {
    w.removeEventListener("message", onMessage);
    stopWorker();
    settle?.reject(new ReadError("failed", "The reader stopped unexpectedly."));
  };
  w.addEventListener("message", onMessage);
  w.addEventListener("error", onError, { once: true });
  w.postMessage({ ...request, id } as WorkerRequest, transfer);
  return {
    promise,
    cancel() {
      w.removeEventListener("message", onMessage);
      // Stopping the worker also stops the OCR engine inside it.
      stopWorker();
      settle?.reject(new ReadError("cancelled", "Reading was cancelled."));
    },
  };
}

const asResult = (message: Finished): ReadResult => {
  if (message.type !== "result") throw new ReadError("failed", "Unexpected reply from the reader.");
  return { document: message.document, pagesWithoutText: message.pagesWithoutText, photoPages: message.photoPages };
};

/** Reads files into memory first, then starts a worker job; cancelling works at either stage. */
function afterLoading<T>(files: File[], start: (buffers: ArrayBuffer[]) => Job<T>): Job<T> {
  let cancelled = false;
  let inner: Job<T> | null = null;
  const promise = Promise.all(files.map((f) => f.arrayBuffer())).then((buffers) => {
    if (cancelled) throw new ReadError("cancelled", "Reading was cancelled.");
    inner = start(buffers);
    return inner.promise;
  });
  return {
    promise,
    cancel() {
      cancelled = true;
      inner?.cancel();
    },
  };
}

function rejected<T>(error: ReadError): Job<T> {
  return { promise: Promise.reject(error), cancel() {} };
}

/** Reads a PDF on this device. */
export function readPdfOnDevice(file: File, onProgress: (message: string) => void): Job<ReadResult> {
  if (file.size > MAX_PDF_BYTES) return rejected(new ReadError("too_large", "This PDF is larger than 30 MB. Try saving just the bill pages."));
  return afterLoading([file], ([data]) => run({ type: "pdf", name: file.name, data: data! }, [data!], onProgress, asResult));
}

/** Reads text the person pasted. */
export function readTextOnDevice(text: string, name: string, onProgress: (message: string) => void): Job<ReadResult> {
  return run({ type: "text", name, text }, [], onProgress, asResult);
}

function tooBig(files: File[]): ReadError | null {
  const big = files.find((f) => f.size > MAX_PHOTO_BYTES);
  return big ? new ReadError("too_large", `${big.name} is larger than 40 MB. Try a smaller photo or a screenshot.`) : null;
}

/** Checks photos for blur and darkness before reading them, so the person can retake a bad one. */
export function checkPhotosOnDevice(files: File[]): Job<PhotoQuality[]> {
  const error = tooBig(files);
  if (error) return rejected(error);
  return afterLoading(files, (photos) =>
    run({ type: "photo-check", photos }, photos, () => {}, (message) => {
      if (message.type !== "quality") throw new ReadError("failed", "Unexpected reply from the reader.");
      return message.quality;
    }),
  );
}

/** Reads photos of one document (one page per photo), optionally adding them after pages already read. */
export function readPhotosOnDevice(files: File[], name: string, onProgress: (message: string) => void, priorPages?: PageText[]): Job<ReadResult> {
  const error = tooBig(files);
  if (error) return rejected(error);
  return afterLoading(files, (photos) => run({ type: "photos", name, photos, priorPages }, photos, onProgress, asResult));
}

/** Pages ready for the Claude reader (made only after the person chose Claude). */
export function prepareForClaudeOnDevice(files: File[], source: "photos" | "pdf", onProgress: (message: string) => void): Job<{ pages: ReadRequest["pages"]; pageCount: number }> {
  return afterLoading(files, (buffers) =>
    run({ type: "prepare-claude", source, files: buffers }, buffers, onProgress, (message) => {
      if (message.type !== "prepared") throw new ReadError("failed", "Unexpected reply from the reader.");
      return { pages: message.pages, pageCount: message.pageCount };
    }),
  );
}
