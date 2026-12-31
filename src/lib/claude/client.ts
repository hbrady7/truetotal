/**
 * The browser side of the optional Claude reader. It runs only after the
 * person chooses it, and any problem (no key, no credit, busy, slow, refused)
 * means "read on the device instead".
 */
import { type Job, prepareForClaudeOnDevice, ReadError, type ReadResult } from "@/lib/reader/client";
import { claudeToDocument } from "./convert";
import type { ClaudeDocument } from "./schema";
import type { SummaryRequest } from "./requests";

export { claudeStatus, type ClaudeStatus } from "./status";

/** Thrown when Claude can't read the document, so the caller reads it on the device instead. */
export class ClaudeUnavailable extends ReadError {
  constructor() {
    super("failed", "Claude couldn't read it right now.");
  }
}

export function readWithClaude(files: File[], source: "photos" | "pdf", name: string, onProgress: (message: string) => void): Job<ReadResult> {
  const controller = new AbortController();
  let prepare: Job<unknown> | null = null;
  let cancelled = false;
  const promise = (async () => {
    const job = prepareForClaudeOnDevice(files, source, onProgress);
    prepare = job;
    const { pages, pageCount } = await job.promise;
    if (cancelled) throw new ReadError("cancelled", "Reading was cancelled.");
    onProgress(`Claude is reading ${pageCount === 1 ? "the page" : `${pageCount} pages`} (this can take up to a minute)`);
    let response: Response;
    try {
      response = await fetch("/api/read", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pages }),
        signal: controller.signal,
        cache: "no-store",
      });
    } catch {
      if (cancelled) throw new ReadError("cancelled", "Reading was cancelled.");
      throw new ClaudeUnavailable();
    }
    if (!response.ok) throw new ClaudeUnavailable();
    const body = (await response.json().catch(() => null)) as { document?: ClaudeDocument; model?: string } | null;
    if (!body?.document) throw new ClaudeUnavailable();
    try {
      const document = claudeToDocument(body.document, { name, pageCount, model: body.model ?? "claude" });
      return { document, pagesWithoutText: [] };
    } catch {
      throw new ClaudeUnavailable();
    }
  })();
  return {
    promise,
    cancel() {
      cancelled = true;
      controller.abort();
      prepare?.cancel();
    },
  };
}

/** Asks Claude for a plain-English summary. Returns null if it isn't available. */
export async function summarizeWithClaude(facts: SummaryRequest, signal?: AbortSignal): Promise<string | null> {
  try {
    const response = await fetch("/api/summary", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(facts),
      signal,
      cache: "no-store",
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { summary?: string };
    return typeof body.summary === "string" && body.summary.trim() ? body.summary.trim() : null;
  } catch {
    return null;
  }
}
