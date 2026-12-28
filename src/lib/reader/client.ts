/**
 * Main-thread side of the on-device reader. Starts the worker on first use and
 * keeps everything on the device.
 */
import type { CaseDocument } from "@/lib/model";
import type { WorkerRequest, WorkerResponse } from "./worker";

export const MAX_PDF_BYTES = 30 * 1024 * 1024;

export type ReadResult = { document: CaseDocument; pagesWithoutText: number[] };

export class ReadError extends Error {
  constructor(
    public code: "unreadable" | "encrypted" | "too_large" | "failed" | "cancelled" | "unsupported",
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

function run(request: WithoutId<WorkerRequest>, transfer: Transferable[], onProgress: (message: string) => void) {
  const id = `read-${Date.now()}-${(counter += 1)}`;
  const w = getWorker();
  let settle: { resolve: (r: ReadResult) => void; reject: (e: ReadError) => void } | null = null;
  const promise = new Promise<ReadResult>((resolve, reject) => {
    settle = { resolve, reject };
  });
  const onMessage = (event: MessageEvent<WorkerResponse>) => {
    const message = event.data;
    if (message.id !== id) return;
    if (message.type === "progress") onProgress(message.message);
    else {
      w.removeEventListener("message", onMessage);
      if (message.type === "result") settle?.resolve({ document: message.document, pagesWithoutText: message.pagesWithoutText });
      else settle?.reject(new ReadError(message.code, message.message));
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
      stopWorker();
      settle?.reject(new ReadError("cancelled", "Reading was cancelled."));
    },
  };
}

/** Reads a PDF on this device. */
export function readPdfOnDevice(file: File, onProgress: (message: string) => void) {
  if (file.size > MAX_PDF_BYTES) {
    return {
      promise: Promise.reject(new ReadError("too_large", "This PDF is larger than 30 MB. Try saving just the bill pages.")),
      cancel() {},
    };
  }
  let cancelled = false;
  let inner: { cancel(): void } | null = null;
  const promise = file.arrayBuffer().then((data) => {
    if (cancelled) throw new ReadError("cancelled", "Reading was cancelled.");
    const job = run({ type: "pdf", name: file.name, data }, [data], onProgress);
    inner = job;
    return job.promise;
  });
  return {
    promise,
    cancel() {
      cancelled = true;
      inner?.cancel();
    },
  };
}

/** Reads text the person pasted. */
export function readTextOnDevice(text: string, name: string, onProgress: (message: string) => void) {
  return run({ type: "text", name, text }, [], onProgress);
}
