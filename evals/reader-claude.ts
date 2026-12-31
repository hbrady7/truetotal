/**
 * Scores the optional Claude reader on a fixed sample of 30 synthetic
 * documents: 10 text PDFs (sent as text), 10 clean photos and 10 hard photos
 * (sent as JPEGs, prepared like the browser does). Targets (M7): at least 98%
 * of lines exactly right on clean documents and 93% on hard photos.
 *
 *   ANTHROPIC_API_KEY=... npx tsx evals/reader-claude.ts
 *
 * Without a key it does nothing. It costs a few dollars a run on Claude Opus
 * 5.6, so CI runs it at most twice a week (see .github/workflows/site.yml).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import jpeg from "jpeg-js";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { claudeToDocument } from "../src/lib/claude/convert";
import { IMAGE_LONG_EDGE } from "../src/lib/claude/limits";
import { emptyUsage, modelFromEnv, readDocument, ReaderUnavailable, sdkClient, type PageInput } from "../src/lib/claude/reader";
import { rowsFromPages } from "../src/lib/reader";
import { extractPdfText, type PdfJsLike } from "../src/lib/reader/pdf";
import { resizeGray } from "../src/lib/reader/preprocess";
import { toGray } from "../src/lib/reader/ocr";
import { openRasterizer, pickPhotoStyle } from "../tests/synth/photo";
import { Rng } from "../tests/synth/random";
import { pickStyle, renderBill, type TruthDoc } from "../tests/synth/render";
import { buildScenario } from "../tests/synth/scenario";
import { alignLines, lineMismatches } from "./reader-text";

// A fixed sample: the same documents every run, so results can be compared over time.
const SAMPLE = {
  text: Array.from({ length: 10 }, (_, i) => 950_001 + i),
  clean: Array.from({ length: 10 }, (_, i) => 960_001 + i),
  hard: Array.from({ length: 10 }, (_, i) => 965_001 + i),
};

/** Prices per million tokens, checked 2026-12-29 (platform.claude.com models overview). */
const PRICES: Record<string, { input: number; output: number; cacheRead: number }> = {
  "claude-opus-5-6": { input: 4, output: 20, cacheRead: 0.2 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01 },
};

const pdfjs = { getDocument } as unknown as PdfJsLike;

async function textPages(pdf: Uint8Array): Promise<PageInput[]> {
  const result = await extractPdfText(pdfjs, pdf);
  const rows = rowsFromPages(result.pages);
  return result.pages.map((p) => ({
    type: "text" as const,
    text: rows
      .filter((r) => r.page === p.page)
      .map((r) => r.cells.map((c) => c.text).join(" | "))
      .join("\n"),
  }));
}

/** Like the browser: long edge 1,600 pixels, JPEG quality 80. Grayscale is enough for a bill. */
function photoPage(bytes: Buffer): PageInput {
  const decoded = jpeg.decode(bytes, { useTArray: true, formatAsRGBA: true, maxMemoryUsageInMB: 1024 });
  const scale = Math.min(1, IMAGE_LONG_EDGE / Math.max(decoded.width, decoded.height));
  const small = resizeGray({ data: toGray(decoded.data), width: decoded.width, height: decoded.height }, Math.round(decoded.width * scale), Math.round(decoded.height * scale));
  const rgba = new Uint8Array(small.data.length * 4);
  small.data.forEach((v, i) => rgba.set([v, v, v, 255], i * 4));
  const encoded = jpeg.encode({ data: rgba, width: small.width, height: small.height }, 80);
  return { type: "image", mediaType: "image/jpeg", data: Buffer.from(encoded.data).toString("base64") };
}

async function main() {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    console.log("No ANTHROPIC_API_KEY: skipping the Claude reader eval.");
    return;
  }
  const model = modelFromEnv();
  const client = sdkClient(new Anthropic({ apiKey }));
  const usage = emptyUsage();
  const rasterizer = await openRasterizer();
  const stats: Record<string, { docs: number; lines: number; exact: number; failed: number }> = {};
  const problems: { id: string; problems: string[] }[] = [];
  for (const [kind, seeds] of Object.entries(SAMPLE)) {
    stats[kind] = { docs: 0, lines: 0, exact: 0, failed: 0 };
    for (const seed of seeds) {
      const scenario = buildScenario(seed);
      const { bytes, truth } = (await renderBill(scenario, pickStyle(new Rng(seed * 31 + 7), scenario))) as { bytes: Uint8Array; truth: TruthDoc };
      const pages =
        kind === "text"
          ? await textPages(bytes)
          : (await rasterizer.toPhotos(bytes, pickPhotoStyle(new Rng(seed * 17 + 3), kind === "hard" ? "hard" : "clean"))).map(photoPage);
      const s = stats[kind]!;
      s.docs += 1;
      s.lines += truth.lines.length;
      try {
        const { output } = await readDocument(client, pages.slice(0, 10), { model, usage });
        const doc = claudeToDocument(output, { name: `${kind}-${seed}`, pageCount: pages.length, model });
        const issues: string[] = [];
        for (const pair of alignLines(truth.lines, doc.lines)) {
          if (pair.truth && pair.got) {
            const diffs = lineMismatches(pair.truth, pair.got);
            if (diffs.length === 0) s.exact += 1;
            else issues.push(diffs.join("; "));
          } else if (pair.truth) issues.push(`missed: ${pair.truth.description}`);
          else if (pair.got) issues.push(`extra: ${pair.got.description}`);
        }
        if (issues.length) problems.push({ id: `${kind}-${seed}`, problems: issues.slice(0, 6) });
      } catch (error) {
        s.failed += 1;
        problems.push({ id: `${kind}-${seed}`, problems: [`unavailable: ${error instanceof ReaderUnavailable ? error.reason : "error"}`] });
      }
    }
  }
  await rasterizer.close();
  const price = PRICES[model];
  const costUsd = price ? ((usage.inputTokens - usage.cacheReadTokens) * price.input + usage.cacheReadTokens * price.cacheRead + usage.outputTokens * price.output) / 1_000_000 : null;
  const rate = (k: string) => Number((stats[k]!.exact / Math.max(1, stats[k]!.lines)).toFixed(4));
  const cleanLines = stats.text!.lines + stats.clean!.lines;
  const report = {
    eval: "reader-claude",
    model,
    ranAt: new Date().toISOString().slice(0, 10),
    stats,
    exactLineRecall: { text: rate("text"), clean: rate("clean"), hard: rate("hard"), cleanDocuments: Number(((stats.text!.exact + stats.clean!.exact) / Math.max(1, cleanLines)).toFixed(4)) },
    target: { cleanDocuments: 0.98, hard: 0.93 },
    usage,
    estimatedCostUsd: costUsd === null ? null : Number(costUsd.toFixed(2)),
    problems: problems.slice(0, 20),
  };
  mkdirSync(path.join("evals", "reports"), { recursive: true });
  writeFileSync(path.join("evals", "reports", "reader-claude.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ ...report, problems: problems.length }, null, 2));
}

await main();
