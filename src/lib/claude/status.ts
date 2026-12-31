/** Whether the site has the Claude reader turned on. Tiny, so the checker can ask on load. */
export type ClaudeStatus = "on" | "off";

let status: Promise<ClaudeStatus> | null = null;

/** Asked once per page load; anything but a clear "on" means off. */
export function claudeStatus(): Promise<ClaudeStatus> {
  status ??= fetch("/api/health", { cache: "no-store", signal: AbortSignal.timeout(5000) })
    .then((r) => (r.ok ? r.json() : null))
    .then((body: { reader?: string } | null) => (body?.reader === "on" ? ("on" as const) : ("off" as const)))
    .catch(() => "off" as const);
  return status;
}
