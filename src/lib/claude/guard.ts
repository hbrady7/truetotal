/**
 * Protections for the Claude routes: same-origin requests only, a strict size
 * limit and simple per-instance throttling. A Vercel WAF rate-limit rule (free
 * on Hobby) sits in front, and the API credit cap is the final backstop.
 */

/** Vercel Functions accept request bodies up to 4.5 MB; stay under it. */
export const MAX_BODY_BYTES = 4_400_000;

/** Only this site's own pages may call the routes. */
export function isSameOrigin(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return Boolean(host) && new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** Reads the body as text, refusing anything over the limit. */
export async function readLimitedBody(request: Request, limit = MAX_BODY_BYTES): Promise<string | null> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > limit) return null;
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    all.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder().decode(all);
}

/** A sliding-window counter per key, in this instance's memory only. Keys are hashed; nothing is logged. */
export class Throttle {
  private hits = new Map<string, number[]>();
  constructor(
    private perKey: number,
    private total: number,
    private windowMs: number,
  ) {}

  /** True if the request may go ahead (and counts it). */
  allow(key: string, now = Date.now()): boolean {
    const since = now - this.windowMs;
    let all = 0;
    for (const [k, times] of this.hits) {
      const recent = times.filter((t) => t > since);
      if (recent.length) this.hits.set(k, recent);
      else this.hits.delete(k);
      all += recent.length;
    }
    const mine = this.hits.get(key) ?? [];
    if (mine.length >= this.perKey || all >= this.total) return false;
    mine.push(now);
    this.hits.set(key, mine);
    return true;
  }
}

/** A short, one-way key for the caller's network address, so raw IPs are never kept. */
export async function callerKey(request: Request): Promise<string> {
  const ip = request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`truetotal:${ip}`));
  return [...new Uint8Array(digest).slice(0, 8)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** The only fields ever logged for a Claude request. */
export type RequestLog = {
  route: "read" | "summary";
  id: string;
  status: number;
  pages?: number;
  ms: number;
  calls?: number;
  inputTokens?: number;
  outputTokens?: number;
  cacheReadTokens?: number;
  reason?: string;
};

export function logRequest(entry: RequestLog) {
  console.log(JSON.stringify(entry));
}
