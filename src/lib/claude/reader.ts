/**
 * Server-side Claude reader and summary writer. Everything happens in memory:
 * nothing is stored, and nothing about the document is logged. Any problem
 * becomes a ReaderUnavailable error, so the browser falls back to reading on
 * the device.
 */
import type Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { MAX_PAGES } from "./limits";
import { READER_INSTRUCTIONS, SUMMARY_INSTRUCTIONS } from "./prompt";
import type { ReadRequest } from "./requests";
import { type ClaudeDocument, ClaudeDocumentSchema, type ClaudeSummary, ClaudeSummarySchema } from "./schema";

export const DEFAULT_MODEL = "claude-opus-5-6";
/** Thinking counts toward max_tokens, so leave room for it. */
const READ_MAX_TOKENS = 32_000;
const SUMMARY_MAX_TOKENS = 4_000;
/** The route's maxDuration is 120 seconds; leave time to answer. */
const CALL_TIMEOUT_MS = 100_000;
const SERVER_FALLBACK_BETA = "server-side-fallback-2026-07-01";

export type ReaderFailure = "refused" | "schema" | "too_long" | "error";

export class ReaderUnavailable extends Error {
  constructor(public reason: ReaderFailure) {
    super(`Claude reader unavailable: ${reason}`);
  }
}

export type PageInput = ReadRequest["pages"][number];

export type Usage = { calls: number; inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number };

export function emptyUsage(): Usage {
  return { calls: 0, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };
}

/** The model from CLAUDE_MODEL, or the default. */
export function modelFromEnv(env: Record<string, string | undefined> = process.env): string {
  const model = env.CLAUDE_MODEL?.trim();
  return model && /^claude-[a-z0-9.-]+$/.test(model) ? model : DEFAULT_MODEL;
}

/** Server-side fallback after a refusal isn't offered on Claude Haiku 5.5 (refusals and fallback docs). */
export function serverFallbackAvailable(model: string): boolean {
  return !model.startsWith("claude-haiku-5-5");
}

type ParsedResponse<T> = {
  stop_reason: string | null;
  parsed_output: T | null;
  usage?: { input_tokens?: number | null; output_tokens?: number | null; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null };
};

/** The two SDK calls we use, so tests can pass a fake. */
export type ClaudeClient = {
  parse<T>(params: Record<string, unknown>, options: { signal?: AbortSignal; fallback: boolean }): Promise<ParsedResponse<T>>;
};

/** Wraps the Anthropic SDK client. */
export function sdkClient(client: Anthropic): ClaudeClient {
  return {
    async parse<T>(params: Record<string, unknown>, options: { signal?: AbortSignal; fallback: boolean }) {
      const requestOptions = { signal: options.signal, timeout: CALL_TIMEOUT_MS, maxRetries: 1 };
      if (options.fallback) {
        // Retries a refused request on the model Anthropic recommends, inside the same call.
        const beta = client.beta.messages as unknown as { parse(p: unknown, o: unknown): Promise<ParsedResponse<T>> };
        return beta.parse({ ...params, fallbacks: "default", betas: [SERVER_FALLBACK_BETA] }, requestOptions);
      }
      const messages = client.messages as unknown as { parse(p: unknown, o: unknown): Promise<ParsedResponse<T>> };
      return messages.parse(params, requestOptions);
    },
  };
}

function addUsage(total: Usage, response: ParsedResponse<unknown>) {
  total.calls += 1;
  total.inputTokens += response.usage?.input_tokens ?? 0;
  total.outputTokens += response.usage?.output_tokens ?? 0;
  total.cacheReadTokens += response.usage?.cache_read_input_tokens ?? 0;
  total.cacheWriteTokens += response.usage?.cache_creation_input_tokens ?? 0;
}

type CallOptions = {
  client: ClaudeClient;
  model: string;
  params: Record<string, unknown>;
  signal?: AbortSignal;
  usage: Usage;
};

/**
 * One structured request with the stop-reason handling the API docs describe:
 * a refusal is retried with server-side fallback (where offered), and a
 * response that broke the schema is retried once.
 */
async function structuredCall<T>({ client, model, params, signal, usage }: CallOptions): Promise<ParsedResponse<T>> {
  const call = async (fallback: boolean) => {
    try {
      const response = await client.parse<T>({ model, ...params }, { signal, fallback });
      addUsage(usage, response);
      return response;
    } catch {
      // No key, no credit, a rate limit, a timeout or an outage: the browser reads on the device.
      throw new ReaderUnavailable("error");
    }
  };
  let response = await call(false);
  if (response.stop_reason === "refusal" && serverFallbackAvailable(model)) response = await call(true);
  if (response.stop_reason === "schema_enforcement_failed") response = await call(false);
  return response;
}

function contentFor(pages: PageInput[], firstPage: number) {
  const blocks: Record<string, unknown>[] = [];
  pages.forEach((page, i) => {
    const n = firstPage + i;
    if (page.type === "image") {
      blocks.push({ type: "text", text: `Page ${n}:` });
      blocks.push({ type: "image", source: { type: "base64", media_type: page.mediaType, data: page.data } });
    } else {
      blocks.push({ type: "text", text: `Page ${n} (the PDF's own text, row by row):\n${page.text}` });
    }
  });
  blocks.push({ type: "text", text: `Read ${pages.length === 1 ? "this page" : `these ${pages.length} pages`} and return the document in the requested format.` });
  return blocks;
}

/** Joins the results of reading a long document in parts. */
export function mergeDocuments(parts: ClaudeDocument[]): ClaudeDocument {
  const [first, ...rest] = parts;
  if (!first) throw new ReaderUnavailable("error");
  const merged: ClaudeDocument = structuredClone(first);
  for (const part of rest) {
    for (const key of Object.keys(merged.header) as (keyof ClaudeDocument["header"])[]) {
      if (key === "totals") continue;
      if (merged.header[key] === null) (merged.header as Record<string, unknown>)[key] = part.header[key];
    }
    for (const key of Object.keys(merged.header.totals) as (keyof ClaudeDocument["header"]["totals"])[]) {
      // Totals are usually printed on the last page, so later parts win.
      if (part.header.totals[key] !== null) merged.header.totals[key] = part.header.totals[key];
    }
    merged.lines.push(...part.lines);
    if (part.eob) {
      if (!merged.eob) merged.eob = part.eob;
      else {
        merged.eob.lines.push(...part.eob.lines);
        merged.eob.denied = merged.eob.denied || part.eob.denied;
        for (const key of Object.keys(merged.eob.totals) as (keyof NonNullable<ClaudeDocument["eob"]>["totals"])[]) {
          if (part.eob.totals[key] !== null) merged.eob.totals[key] = part.eob.totals[key];
        }
      }
    }
    merged.notes.push(...part.notes);
    if (merged.kind === "summary_bill" && part.kind === "itemized_bill") merged.kind = "itemized_bill";
  }
  return merged;
}

export async function readDocument(
  client: ClaudeClient,
  pages: PageInput[],
  options: { model: string; signal?: AbortSignal; usage?: Usage },
): Promise<{ output: ClaudeDocument; usage: Usage }> {
  if (pages.length === 0 || pages.length > MAX_PAGES) throw new ReaderUnavailable("error");
  const usage = options.usage ?? emptyUsage();

  const readPart = async (part: PageInput[], firstPage: number): Promise<ClaudeDocument> => {
    const response = await structuredCall<ClaudeDocument>({
      client,
      model: options.model,
      signal: options.signal,
      usage,
      params: {
        max_tokens: READ_MAX_TOKENS,
        system: [{ type: "text", text: READER_INSTRUCTIONS, cache_control: { type: "ephemeral" } }],
        messages: [{ role: "user", content: contentFor(part, firstPage) }],
        output_config: { format: zodOutputFormat(ClaudeDocumentSchema), effort: "medium" },
      },
    });
    switch (response.stop_reason) {
      case "end_turn":
        if (!response.parsed_output) throw new ReaderUnavailable("schema");
        return response.parsed_output;
      case "max_tokens": {
        // Too much for one answer: read the pages in two halves.
        if (part.length < 2) throw new ReaderUnavailable("too_long");
        const half = Math.ceil(part.length / 2);
        return mergeDocuments([await readPart(part.slice(0, half), firstPage), await readPart(part.slice(half), firstPage + half)]);
      }
      case "refusal":
        throw new ReaderUnavailable("refused");
      case "schema_enforcement_failed":
        throw new ReaderUnavailable("schema");
      default:
        throw new ReaderUnavailable("error");
    }
  };

  return { output: await readPart(pages, 1), usage };
}

/** Facts for the summary: structured data and findings only, never images or personal details. */
export type SummaryFacts = {
  provider?: string;
  documentKinds: string[];
  serviceDates?: string;
  totals: { chargesCents?: number; amountDueCents?: number };
  findings: { title: string; confidence: string; amountCents?: number; nextStep?: string }[];
  possibleSavingsCents: number;
};

export async function writeSummary(
  client: ClaudeClient,
  facts: SummaryFacts,
  options: { model: string; signal?: AbortSignal },
): Promise<{ output: ClaudeSummary; usage: Usage }> {
  const usage = emptyUsage();
  const response = await structuredCall<ClaudeSummary>({
    client,
    model: options.model,
    signal: options.signal,
    usage,
    params: {
      max_tokens: SUMMARY_MAX_TOKENS,
      system: [{ type: "text", text: SUMMARY_INSTRUCTIONS, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: [{ type: "text", text: `Facts (JSON):\n${JSON.stringify(facts)}` }] }],
      output_config: { format: zodOutputFormat(ClaudeSummarySchema), effort: "low" },
    },
  });
  if (response.stop_reason !== "end_turn" || !response.parsed_output?.summary?.trim()) {
    throw new ReaderUnavailable(response.stop_reason === "refusal" ? "refused" : response.stop_reason === "max_tokens" ? "too_long" : "schema");
  }
  return { output: response.parsed_output, usage };
}
