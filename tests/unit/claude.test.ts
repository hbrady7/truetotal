import { describe, expect, it } from "vitest";
import { claudeToDocument } from "@/lib/claude/convert";
import { summaryFacts } from "@/lib/claude/facts";
import { callerKey, isSameOrigin, MAX_BODY_BYTES, readLimitedBody, type RequestLog, Throttle } from "@/lib/claude/guard";
import { type ClaudeClient, DEFAULT_MODEL, mergeDocuments, modelFromEnv, readDocument, ReaderUnavailable, serverFallbackAvailable, writeSummary } from "@/lib/claude/reader";
import { healthBody, readHandler, summaryHandler } from "@/lib/claude/routes";
import type { ClaudeDocument, ClaudeLine } from "@/lib/claude/schema";
import type { CaseDocument } from "@/lib/model";
import type { Finding } from "@/lib/rules/types";

const line = (over: Partial<ClaudeLine> = {}): ClaudeLine => ({
  page: 1,
  date: "2026-10-14",
  revenueCode: "0300",
  code: "36415",
  codeType: "cpt",
  modifiers: [],
  description: "VENIPUNCTURE",
  units: 1,
  amountCents: 4500,
  kind: "charge",
  insurancePaidCents: null,
  adjustmentCents: null,
  patientBalanceCents: null,
  confidence: "high",
  unsure: [],
  ...over,
});

const totals = { chargesCents: null, insurancePaymentsCents: null, adjustmentsCents: null, patientPaymentsCents: null, amountDueCents: null };

const doc = (over: Partial<ClaudeDocument> = {}): ClaudeDocument => ({
  kind: "itemized_bill",
  header: {
    provider: "Example Hospital",
    statementDate: "2026-11-02",
    dueDate: null,
    accountNumber: "SAMPLE123456",
    admissionDate: null,
    dischargeDate: null,
    serviceFromDate: "2026-10-14",
    serviceToDate: "2026-10-14",
    insurerName: null,
    totals: { ...totals, chargesCents: 4500, amountDueCents: 4500 },
  },
  lines: [line()],
  eob: null,
  notes: [],
  ...over,
});

type Call = { params: Record<string, unknown>; fallback: boolean };

/** A fake API client that answers with the given stop reasons in turn. */
function fakeClient(replies: { stop: string; output?: unknown; throws?: boolean }[]) {
  const calls: Call[] = [];
  const client: ClaudeClient = {
    async parse<T>(params: Record<string, unknown>, options: { fallback: boolean }) {
      calls.push({ params, fallback: options.fallback });
      const reply = replies[Math.min(calls.length - 1, replies.length - 1)]!;
      if (reply.throws) throw new Error("rate limited");
      return { stop_reason: reply.stop, parsed_output: (reply.output ?? null) as T | null, usage: { input_tokens: 100, output_tokens: 50, cache_read_input_tokens: 10, cache_creation_input_tokens: 0 } };
    },
  };
  return { client, calls };
}

const image = { type: "image" as const, mediaType: "image/jpeg" as const, data: "AAAA" };

describe("Claude reader: stop reasons and fallbacks", () => {
  it("returns the structured document and counts tokens", async () => {
    const { client, calls } = fakeClient([{ stop: "end_turn", output: doc() }]);
    const { output, usage } = await readDocument(client, [image], { model: DEFAULT_MODEL });
    expect(output.lines).toHaveLength(1);
    expect(usage).toEqual({ calls: 1, inputTokens: 100, outputTokens: 50, cacheReadTokens: 10, cacheWriteTokens: 0 });
    const params = calls[0]!.params as { model: string; system: { cache_control: unknown }[]; output_config: { effort: string } };
    expect(params.model).toBe("claude-opus-5-6");
    expect(params.system[0]!.cache_control).toEqual({ type: "ephemeral" });
    expect(params.output_config.effort).toBe("medium");
    expect(params).not.toHaveProperty("thinking");
  });

  it("retries a refusal with server-side fallback, except on Haiku 5.5", async () => {
    const opus = fakeClient([{ stop: "refusal" }, { stop: "end_turn", output: doc() }]);
    await readDocument(opus.client, [image], { model: "claude-opus-5-6" });
    expect(opus.calls.map((c) => c.fallback)).toEqual([false, true]);
    const haiku = fakeClient([{ stop: "refusal" }]);
    await expect(readDocument(haiku.client, [image], { model: "claude-haiku-5-5" })).rejects.toMatchObject({ reason: "refused" });
    expect(haiku.calls).toHaveLength(1);
    expect(serverFallbackAvailable("claude-haiku-5-5")).toBe(false);
  });

  it("retries a schema failure once, then gives up", async () => {
    const once = fakeClient([{ stop: "schema_enforcement_failed" }, { stop: "end_turn", output: doc() }]);
    await expect(readDocument(once.client, [image], { model: DEFAULT_MODEL })).resolves.toBeTruthy();
    const twice = fakeClient([{ stop: "schema_enforcement_failed" }]);
    await expect(readDocument(twice.client, [image], { model: DEFAULT_MODEL })).rejects.toMatchObject({ reason: "schema" });
    expect(twice.calls).toHaveLength(2);
  });

  it("splits the pages when the answer is too long, keeping page numbers", async () => {
    const { client, calls } = fakeClient([
      { stop: "max_tokens" },
      { stop: "end_turn", output: doc({ lines: [line({ page: 1 })] }) },
      { stop: "end_turn", output: doc({ lines: [line({ page: 2, description: "CBC" })], header: { ...doc().header, totals: { ...totals, chargesCents: 9000 } } }) },
    ]);
    const { output } = await readDocument(client, [image, image], { model: DEFAULT_MODEL });
    expect(output.lines.map((l) => l.page)).toEqual([1, 2]);
    expect(output.header.totals.chargesCents).toBe(9000);
    const secondHalf = JSON.stringify(calls[2]!.params);
    expect(secondHalf).toContain("Page 2:");
    expect(secondHalf).not.toContain("Page 1:");
    const single = fakeClient([{ stop: "max_tokens" }]);
    await expect(readDocument(single.client, [image], { model: DEFAULT_MODEL })).rejects.toMatchObject({ reason: "too_long" });
  });

  it("turns API errors and odd answers into 'unavailable'", async () => {
    await expect(readDocument(fakeClient([{ stop: "", throws: true }]).client, [image], { model: DEFAULT_MODEL })).rejects.toBeInstanceOf(ReaderUnavailable);
    await expect(readDocument(fakeClient([{ stop: "end_turn" }]).client, [image], { model: DEFAULT_MODEL })).rejects.toMatchObject({ reason: "schema" });
    await expect(readDocument(fakeClient([{ stop: "pause_turn" }]).client, [image], { model: DEFAULT_MODEL })).rejects.toMatchObject({ reason: "error" });
    await expect(readDocument(fakeClient([]).client, [], { model: DEFAULT_MODEL })).rejects.toBeInstanceOf(ReaderUnavailable);
    await expect(readDocument(fakeClient([]).client, Array(11).fill(image), { model: DEFAULT_MODEL })).rejects.toBeInstanceOf(ReaderUnavailable);
  });

  it("sends a PDF's text as text", async () => {
    const { client, calls } = fakeClient([{ stop: "end_turn", output: doc() }]);
    await readDocument(client, [{ type: "text", text: "10/14/2026 | 36415 | VENIPUNCTURE | 45.00" }], { model: DEFAULT_MODEL });
    expect(JSON.stringify(calls[0]!.params)).toContain("the PDF's own text");
  });

  it("merges parts: first header facts, last totals, all lines, EOBs and notes", () => {
    const eob = { claimNumber: "C1", providerName: null, networkStatus: "in" as const, denied: false, lines: [], totals: { billedCents: 1, allowedCents: null, planPaidCents: null, patientResponsibilityCents: null } };
    const merged = mergeDocuments([
      doc({ kind: "summary_bill", header: { ...doc().header, dueDate: null }, notes: ["a"], eob }),
      doc({ header: { ...doc().header, dueDate: "2026-12-01" }, notes: ["b"], eob: { ...eob, denied: true, totals: { ...eob.totals, billedCents: 2 } } }),
    ]);
    expect(merged.kind).toBe("itemized_bill");
    expect(merged.header.dueDate).toBe("2026-12-01");
    expect(merged.lines).toHaveLength(2);
    expect(merged.eob?.denied).toBe(true);
    expect(merged.eob?.totals.billedCents).toBe(2);
    expect(merged.notes).toEqual(["a", "b"]);
    expect(() => mergeDocuments([])).toThrow(ReaderUnavailable);
  });

  it("picks the model from CLAUDE_MODEL, or the default", () => {
    expect(modelFromEnv({})).toBe("claude-opus-5-6");
    expect(modelFromEnv({ CLAUDE_MODEL: "claude-haiku-5-5" })).toBe("claude-haiku-5-5");
    expect(modelFromEnv({ CLAUDE_MODEL: "not a model; rm -rf" })).toBe("claude-opus-5-6");
  });

  it("writes a summary, or says it can't", async () => {
    const facts = { documentKinds: ["Itemized bill"], totals: {}, findings: [], possibleSavingsCents: 0 };
    const ok = fakeClient([{ stop: "end_turn", output: { summary: "Nothing stood out." } }]);
    expect((await writeSummary(ok.client, facts, { model: DEFAULT_MODEL })).output.summary).toBe("Nothing stood out.");
    expect((ok.calls[0]!.params.output_config as { effort: string }).effort).toBe("low");
    await expect(writeSummary(fakeClient([{ stop: "refusal" }, { stop: "refusal" }]).client, facts, { model: DEFAULT_MODEL })).rejects.toMatchObject({ reason: "refused" });
    await expect(writeSummary(fakeClient([{ stop: "max_tokens" }]).client, facts, { model: DEFAULT_MODEL })).rejects.toMatchObject({ reason: "too_long" });
    await expect(writeSummary(fakeClient([{ stop: "end_turn", output: { summary: " " } }]).client, facts, { model: DEFAULT_MODEL })).rejects.toMatchObject({ reason: "schema" });
  });
});

describe("Claude output to a checked document", () => {
  it("keeps good values, marks doubtful ones and drops bad ones", () => {
    const d = claudeToDocument(
      doc({
        lines: [
          line(),
          line({ date: "2026-02-30", revenueCode: "300", modifiers: ["25", "toolong", " rt "], confidence: "low", unsure: ["code"], units: 0 }),
          line({ kind: "payment", amountCents: 1000, description: "Insurance payment" }),
          line({ amountCents: 1.5 }),
        ],
        notes: ["Page 2 is cut off.", "x".repeat(400), "b", "c"],
      }),
      { name: "bill.jpg", pageCount: 1, model: "claude-opus-5-6", now: new Date("2026-12-29T00:00:00Z") },
    );
    expect(d.source).toBe("claude");
    expect(d.readerVersion).toBe("claude:claude-opus-5-6");
    expect(d.lines).toHaveLength(3);
    const [good, doubtful, payment] = d.lines;
    expect(good).toMatchObject({ date: "2026-10-14", revenueCode: "0300", code: "36415", amountCents: 4500, confidence: 0.95 });
    expect(doubtful).toMatchObject({ date: undefined, revenueCode: "0300", modifiers: ["25", "RT"], units: 1 });
    expect(doubtful!.fieldConfidence).toMatchObject({ date: 0.5, code: 0.5, units: 0.5 });
    expect(payment).toMatchObject({ kind: "payment", amountCents: -1000 });
    expect(d.notes[0]).toMatch(/^Claude read this document/);
    expect(d.notes).toHaveLength(4);
    expect(d.notes[2]!.length).toBe(300);
    expect(d.header.totals.amountDueCents).toBe(4500);
  });

  it("reads an EOB", () => {
    const d = claudeToDocument(
      doc({
        kind: "itemized_bill",
        lines: [],
        eob: {
          claimNumber: "CLM-1",
          providerName: null,
          networkStatus: "out",
          denied: true,
          lines: [{ date: "2026-10-14", code: "36415", description: "Lab", billedCents: 4500, allowedCents: 1000, planPaidCents: 0, deductibleCents: null, copayCents: null, coinsuranceCents: null, notCoveredCents: 4500, patientResponsibilityCents: 4500, remarkCodes: ["N130", ""] }],
          totals: { billedCents: 4500, allowedCents: 1000, planPaidCents: 0, patientResponsibilityCents: 4500 },
        },
      }),
      { name: "eob.pdf", pageCount: 1, model: "claude-haiku-5-5" },
    );
    expect(d.kind).toBe("eob");
    expect(d.eob).toMatchObject({ claimNumber: "CLM-1", networkStatus: "out", denied: true, providerName: "Example Hospital" });
    expect(d.eob!.lines[0]!.remarkCodes).toEqual(["N130"]);
  });
});

describe("summary facts", () => {
  it("send findings and totals, never account numbers", () => {
    const documents = [claudeToDocument(doc(), { name: "bill", pageCount: 1, model: "m" })] as CaseDocument[];
    const finding = (confidence: Finding["confidence"], title: string, cents: number): Finding =>
      ({ title, confidence, impactByLine: { a: cents }, impactOtherCents: 0, nextSteps: [{ kind: "letter", template: "x", label: "Write the letter" }] }) as unknown as Finding;
    const facts = summaryFacts(documents, [finding("good_to_know", "Price", 0), finding("likely_mistake", "Duplicate", 4500)], { likelyCents: 4500, worthAskingCents: 0 });
    expect(facts.findings.map((f) => f.title)).toEqual(["Duplicate", "Price"]);
    expect(facts.findings[0]).toMatchObject({ amountCents: 4500, nextStep: "Write the letter" });
    expect(facts.findings[1]!.amountCents).toBeUndefined();
    expect(facts.serviceDates).toBe("2026-10-14");
    expect(JSON.stringify(facts)).not.toContain("SAMPLE123456");
  });
});

const req = (body: unknown, headers: Record<string, string> = {}) =>
  new Request("https://truetotal.example/api/read", {
    method: "POST",
    headers: { host: "truetotal.example", origin: "https://truetotal.example", "sec-fetch-site": "same-origin", "content-type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

describe("route protections", () => {
  it("accepts only this site's own pages", () => {
    expect(isSameOrigin(req({}))).toBe(true);
    expect(isSameOrigin(req({}, { "sec-fetch-site": "cross-site" }))).toBe(false);
    expect(isSameOrigin(req({}, { origin: "https://evil.example" }))).toBe(false);
    expect(isSameOrigin(req({}, { origin: "not a url" }))).toBe(false);
    expect(isSameOrigin(new Request("https://truetotal.example/api/read", { method: "POST", headers: { host: "truetotal.example" } }))).toBe(false);
  });

  it("refuses bodies over the limit", async () => {
    expect(await readLimitedBody(req("x".repeat(100)), 50)).toBeNull();
    expect(await readLimitedBody(req("hello"), 50)).toBe("hello");
    expect(await readLimitedBody(req("x", { "content-length": String(MAX_BODY_BYTES + 1) }))).toBeNull();
  });

  it("throttles per caller and in total", () => {
    const t = new Throttle(2, 3, 1000);
    expect([t.allow("a", 0), t.allow("a", 1), t.allow("a", 2)]).toEqual([true, true, false]);
    expect([t.allow("b", 3), t.allow("c", 4)]).toEqual([true, false]);
    expect(t.allow("a", 2000)).toBe(true);
  });

  it("keys callers by a hash, never the raw address", async () => {
    const key = await callerKey(req({}, { "x-real-ip": "203.0.113.7" }));
    expect(key).toMatch(/^[0-9a-f]{16}$/);
    expect(key).not.toContain("203");
    expect(await callerKey(req({}, { "x-forwarded-for": "203.0.113.7, 10.0.0.1" }))).toBe(key);
  });
});

describe("the read and summary routes", () => {
  const setup = (replies: { stop: string; output?: unknown; throws?: boolean }[], apiKey: string | undefined = "test-key") => {
    const logs: RequestLog[] = [];
    const fake = fakeClient(replies);
    const deps = { apiKey: () => apiKey, client: () => fake.client, throttle: new Throttle(100, 100, 60_000), log: (e: RequestLog) => logs.push(e), model: () => "claude-opus-5-6" };
    return { read: readHandler(deps), summary: summaryHandler(deps), logs, calls: fake.calls };
  };

  it("reads a document and logs only counts", async () => {
    const { read, logs } = setup([{ stop: "end_turn", output: doc() }]);
    const res = await read(req({ pages: [{ type: "text", text: "VENIPUNCTURE 45.00" }] }));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = (await res.json()) as { document: ClaudeDocument; model: string };
    expect(body.model).toBe("claude-opus-5-6");
    expect(body.document.lines).toHaveLength(1);
    expect(Object.keys(logs[0]!).sort()).toEqual(["cacheReadTokens", "cacheWriteTokens", "calls", "id", "inputTokens", "ms", "outputTokens", "pages", "route", "status"]);
    expect(JSON.stringify(logs)).not.toContain("VENIPUNCTURE");
  });

  it("falls back cleanly in every failure case", async () => {
    expect((await setup([], undefined).read(req({ pages: [image] }))).status).toBe(503);
    expect((await setup([]).read(req({ pages: [image] }, { origin: "https://evil.example" }))).status).toBe(403);
    expect((await setup([]).read(req("not json"))).status).toBe(400);
    expect((await setup([]).read(req({ pages: [] }))).status).toBe(400);
    expect((await setup([]).read(req({ pages: [{ type: "image", mediaType: "image/gif", data: "AAAA" }] }))).status).toBe(400);
    expect((await setup([]).read(req({ pages: [image] }, { "content-length": "999999999" }))).status).toBe(413);
    const failing = setup([{ stop: "", throws: true }]);
    const res = await failing.read(req({ pages: [image] }));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "reader_unavailable" });
    expect(failing.logs[0]!.reason).toBe("error");
  });

  it("throttles busy callers", async () => {
    const logs: RequestLog[] = [];
    const read = readHandler({ apiKey: () => "k", client: () => fakeClient([{ stop: "end_turn", output: doc() }]).client, throttle: new Throttle(1, 10, 60_000), log: (e) => logs.push(e) });
    expect((await read(req({ pages: [image] }))).status).toBe(200);
    expect((await read(req({ pages: [image] }))).status).toBe(429);
  });

  it("writes summaries through the same protections", async () => {
    const facts = { documentKinds: ["Itemized bill"], totals: {}, findings: [{ title: "Duplicate", confidence: "Likely mistake", amountCents: 100 }], possibleSavingsCents: 100 };
    const ok = setup([{ stop: "end_turn", output: { summary: "  One charge may be a duplicate.  " } }]);
    const res = await ok.summary(req(facts));
    expect(await res.json()).toEqual({ summary: "One charge may be a duplicate." });
    expect((await setup([]).summary(req({ nope: true }))).status).toBe(400);
    expect((await setup([], undefined).summary(req(facts))).status).toBe(503);
    expect((await setup([{ stop: "refusal" }]).summary(req(facts))).status).toBe(503);
    expect((await setup([]).summary(req(facts, { "sec-fetch-site": "cross-site" }))).status).toBe(403);
  });

  it("reports health without the key", () => {
    expect(healthBody(undefined, { mue: { version: "2027q1" }, x: {} })).toEqual({ reader: "off", data: { mue: "2027q1", x: "unknown" } });
    expect(JSON.stringify(healthBody("fake-test-key", {}))).not.toContain("fake-test-key");
    expect(healthBody("fake-test-key", {}).reader).toBe("on");
  });
});
