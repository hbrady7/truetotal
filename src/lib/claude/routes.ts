/**
 * The Claude routes' logic, with the API client and settings passed in so
 * tests run without a key or the network. The route files under app/api only
 * wire these up.
 */
import { callerKey, isSameOrigin, logRequest, readLimitedBody, type RequestLog, Throttle } from "./guard";
import { type ClaudeClient, modelFromEnv, readDocument, ReaderUnavailable, writeSummary } from "./reader";
import { ReadRequestSchema, SummaryRequestSchema } from "./requests";

export type RouteDeps = {
  /** The API key, or undefined when the owner hasn't added one. */
  apiKey: () => string | undefined;
  client: (apiKey: string) => ClaudeClient;
  model?: () => string;
  throttle: Throttle;
  log?: (entry: RequestLog) => void;
};

const NO_STORE = { "Cache-Control": "no-store" };

function responder(route: RequestLog["route"], log: (entry: RequestLog) => void) {
  const started = Date.now();
  const id = crypto.randomUUID().slice(0, 8);
  return (status: number, body: unknown, extra: Partial<RequestLog> = {}) => {
    log({ route, id, status, ms: Date.now() - started, ...extra });
    return Response.json(body, { status, headers: NO_STORE });
  };
}

async function parseJson(request: Request): Promise<unknown | null> {
  const text = await readLimitedBody(request);
  if (text === null) return null;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export function readHandler(deps: RouteDeps) {
  return async function POST(request: Request): Promise<Response> {
    const respond = responder("read", deps.log ?? logRequest);
    if (!isSameOrigin(request)) return respond(403, { error: "forbidden" });
    const apiKey = deps.apiKey();
    if (!apiKey) return respond(503, { error: "reader_unavailable" }, { reason: "off" });
    if (!deps.throttle.allow(await callerKey(request))) return respond(429, { error: "busy" });
    const json = await parseJson(request);
    if (json === null) return respond(413, { error: "bad_request" }, { reason: "too_large" });
    const parsed = ReadRequestSchema.safeParse(json);
    if (!parsed.success) return respond(400, { error: "bad_request" });
    const pages = parsed.data.pages.length;
    const model = (deps.model ?? modelFromEnv)();
    try {
      const { output, usage } = await readDocument(deps.client(apiKey), parsed.data.pages, { model, signal: request.signal });
      return respond(200, { document: output, model }, { pages, ...usage });
    } catch (error) {
      return respond(503, { error: "reader_unavailable" }, { pages, reason: error instanceof ReaderUnavailable ? error.reason : "error" });
    }
  };
}

export function summaryHandler(deps: RouteDeps) {
  return async function POST(request: Request): Promise<Response> {
    const respond = responder("summary", deps.log ?? logRequest);
    if (!isSameOrigin(request)) return respond(403, { error: "forbidden" });
    const apiKey = deps.apiKey();
    if (!apiKey) return respond(503, { error: "reader_unavailable" }, { reason: "off" });
    if (!deps.throttle.allow(await callerKey(request))) return respond(429, { error: "busy" });
    const json = await parseJson(request);
    const parsed = SummaryRequestSchema.safeParse(json);
    if (!parsed.success) return respond(400, { error: "bad_request" });
    try {
      const { output, usage } = await writeSummary(deps.client(apiKey), parsed.data, { model: (deps.model ?? modelFromEnv)(), signal: request.signal });
      return respond(200, { summary: output.summary.trim().slice(0, 1200) }, { ...usage });
    } catch (error) {
      return respond(503, { error: "reader_unavailable" }, { reason: error instanceof ReaderUnavailable ? error.reason : "error" });
    }
  };
}

/** Whether the Claude reader is on, and which data versions are live. Never the key or the model. */
export function healthBody(apiKey: string | undefined, datasets: Record<string, { version?: string }>) {
  return {
    reader: apiKey ? "on" : "off",
    data: Object.fromEntries(Object.entries(datasets).map(([name, d]) => [name, d.version ?? "unknown"])),
  } as const;
}
