/**
 * Scores on-device reading of photos (D.2 targets): at least 90% of lines
 * exactly right on clean photos, and hard photos degrade gracefully: lines we
 * get wrong should be flagged for review (low confidence) rather than look sure.
 *
 *   npx tsx evals/reader-photo.ts --set tune      (seeds 30001+)
 *   npx tsx evals/reader-photo.ts --set holdout   (seeds 930001+, never tuned against)
 *   add --quick for the small slice that verify runs, --limit N for the first N, --show for details
 *
 * Photos are generated once into tests/fixtures/generated/photos/ (not committed).
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import jpeg from "jpeg-js";
import { createWorker, type Worker } from "tesseract.js";
import { readPages } from "../src/lib/reader";
import { pageFromOcr, toGray, type OcrBlock } from "../src/lib/reader/ocr";
import { OCR_MODEL_FOLDER } from "../src/lib/reader/ocr-assets";
import { preprocess, toPgm } from "../src/lib/reader/preprocess";
import type { BillLine } from "../src/lib/model";
import { type PhotoKind, openRasterizer, pickPhotoStyle } from "../tests/synth/photo";
import { Rng } from "../tests/synth/random";
import { pickStyle, renderBill, type TruthDoc } from "../tests/synth/render";
import { buildScenario } from "../tests/synth/scenario";
import { alignLines, lineMismatches } from "./reader-text";

// 300 photo documents in all (generator version 2). The holdout set is never tuned against.
export const PHOTO_SETS = {
  tune: { seed: 30_001, clean: 120, hard: 60 },
  holdout: { seed: 930_001, clean: 80, hard: 40 },
  // Extra photos for finding failure modes after a holdout run, without looking at the holdout.
  dev: { seed: 60_001, clean: 0, hard: 80 },
  // Development photos of the layouts the other sets have few of (use with --layouts).
  layouts: { seed: 70_001, clean: 0, hard: 40 },
} as const;
const QUICK = { clean: 8, hard: 4 };

export const OCR_LANG_PATH = path.join(process.cwd(), "node_modules", "@tesseract.js-data", "eng", process.env.OCR_MODEL ?? OCR_MODEL_FOLDER);

/** Decodes a JPEG and runs the same clean-up the browser runs before OCR. */
export function preparePhoto(bytes: Buffer) {
  const decoded = jpeg.decode(bytes, { useTArray: true, formatAsRGBA: true, maxMemoryUsageInMB: 1024 });
  const raw = { data: toGray(decoded.data), width: decoded.width, height: decoded.height };
  return process.env.OCR_RAW ? raw : preprocess(raw);
}

export async function ocrWorker(): Promise<Worker> {
  const worker = await createWorker("eng", 1, { langPath: OCR_LANG_PATH, gzip: true, cacheMethod: "none" });
  if (process.env.OCR_PSM) await worker.setParameters({ tessedit_pageseg_mode: process.env.OCR_PSM as never });
  return worker;
}

export async function readPhotos(worker: Worker, images: Buffer[], name: string) {
  const pages = [];
  for (const [index, image] of images.entries()) {
    const prepared = preparePhoto(image);
    const { data } = await worker.recognize(Buffer.from(toPgm(prepared)), { rotateAuto: true }, { blocks: true });
    pages.push(pageFromOcr(data.blocks as unknown as OcrBlock[], index + 1, prepared.width, prepared.height));
  }
  return readPages(pages, { name, source: "image-ocr", now: new Date("2026-12-28T12:00:00Z") });
}

type Item = { id: string; kind: PhotoKind; truth: TruthDoc; images: Buffer[] };

async function generate(setName: keyof typeof PHOTO_SETS, quick: boolean): Promise<Item[]> {
  const set = PHOTO_SETS[setName];
  const dir = path.join("tests", "fixtures", "generated", "photos", setName);
  mkdirSync(dir, { recursive: true });
  const limit = process.argv.includes("--limit") ? Number(process.argv[process.argv.indexOf("--limit") + 1]) : null;
  const counts = quick ? QUICK : limit ? { clean: Math.min(set.clean, limit), hard: Math.min(set.hard, Math.ceil(limit / 2)) } : set;
  const only = process.argv.includes("--kind") ? process.argv[process.argv.indexOf("--kind") + 1] : null;
  // --layouts a,b: only bills in these layouts (seeds are scanned until there are enough), for development.
  const layouts = process.argv.includes("--layouts") ? process.argv[process.argv.indexOf("--layouts") + 1]!.split(",") : null;
  const seedsFor = (start: number, count: number) => {
    if (!layouts) return Array.from({ length: count }, (_, i) => start + i);
    const out: number[] = [];
    for (let seed = start; out.length < count && seed < start + 100_000; seed += 1) {
      if (layouts.includes(pickStyle(new Rng(seed * 31 + 7), buildScenario(seed)).layout)) out.push(seed);
    }
    return out;
  };
  const wanted: { seed: number; kind: PhotoKind }[] = [
    ...seedsFor(set.seed, counts.clean).map((seed) => ({ seed, kind: "clean" as const })),
    ...seedsFor(set.seed + 5000, counts.hard).map((seed) => ({ seed, kind: "hard" as const })),
  ].filter((w) => !only || w.kind === only);
  let rasterizer: Awaited<ReturnType<typeof openRasterizer>> | null = null;
  const items: Item[] = [];
  for (const { seed, kind } of wanted) {
    const id = `photo-${kind}-${seed}`;
    const truthFile = path.join(dir, `${id}.json`);
    const scenario = buildScenario(seed);
    const style = pickStyle(new Rng(seed * 31 + 7), scenario);
    if (!existsSync(truthFile)) {
      rasterizer ??= await openRasterizer();
      const { bytes, truth } = await renderBill(scenario, style);
      const photos = await rasterizer.toPhotos(bytes, pickPhotoStyle(new Rng(seed * 17 + 3), kind));
      photos.forEach((p, i) => writeFileSync(path.join(dir, `${id}-${i + 1}.jpg`), p));
      writeFileSync(truthFile, JSON.stringify({ truth, pages: photos.length }));
    }
    const saved = JSON.parse(readFileSync(truthFile, "utf8")) as { truth: TruthDoc; pages: number };
    const images = Array.from({ length: saved.pages }, (_, i) => readFileSync(path.join(dir, `${id}-${i + 1}.jpg`)));
    items.push({ id, kind, truth: saved.truth, images });
  }
  await rasterizer?.close();
  return items;
}

/** A line looks doubtful when the reader flagged a field for review. */
function flagged(line: BillLine): boolean {
  return line.confidence < 0.8 || Object.values(line.fieldConfidence).some((v) => v < 0.8);
}

async function main() {
  const setName = (process.argv[process.argv.indexOf("--set") + 1] ?? "tune") as keyof typeof PHOTO_SETS;
  const quick = process.argv.includes("--quick");
  const items = await generate(setName, quick);
  const worker = await ocrWorker();
  const stats = { clean: { truth: 0, read: 0, exact: 0 }, hard: { truth: 0, read: 0, exact: 0, wrong: 0, wrongFlagged: 0 } };
  const worst: { id: string; problems: string[] }[] = [];
  for (const item of items) {
    const doc = await readPhotos(worker, item.images, item.id);
    const s = stats[item.kind];
    s.truth += item.truth.lines.length;
    s.read += doc.lines.length;
    const problems: string[] = [];
    for (const pair of alignLines(item.truth.lines, doc.lines)) {
      if (pair.truth && pair.got) {
        const diffs = lineMismatches(pair.truth, pair.got);
        if (diffs.length === 0) s.exact += 1;
        else {
          problems.push(`${flagged(pair.got) ? "flagged" : "UNFLAGGED"}: ${diffs.join("; ")}`);
          if (item.kind === "hard") {
            stats.hard.wrong += 1;
            if (flagged(pair.got)) stats.hard.wrongFlagged += 1;
          }
        }
      } else if (pair.truth) problems.push(`missed: ${pair.truth.description} ${pair.truth.amountCents}`);
      else if (pair.got) {
        problems.push(`extra${flagged(pair.got) ? " (flagged)" : ""}: "${pair.got.description}" ${pair.got.amountCents}`);
        if (item.kind === "hard") {
          stats.hard.wrong += 1;
          if (flagged(pair.got)) stats.hard.wrongFlagged += 1;
        }
      }
    }
    if (problems.length) worst.push({ id: item.id, problems });
  }
  await worker.terminate();
  const rate = (a: number, b: number) => Number((a / Math.max(1, b)).toFixed(4));
  const report = {
    eval: "reader-photo",
    set: setName,
    quick,
    documents: { clean: items.filter((i) => i.kind === "clean").length, hard: items.filter((i) => i.kind === "hard").length },
    clean: { lines: stats.clean.truth, exactLineRecall: rate(stats.clean.exact, stats.clean.truth), exactLinePrecision: rate(stats.clean.exact, stats.clean.read) },
    hard: {
      lines: stats.hard.truth,
      exactLineRecall: rate(stats.hard.exact, stats.hard.truth),
      wrongLines: stats.hard.wrong,
      wrongLinesFlaggedForReview: rate(stats.hard.wrongFlagged, stats.hard.wrong),
    },
    target: { cleanExactLineRecall: 0.9, hardWrongLinesFlagged: 0.8 },
    pass: false,
    worst: worst.slice(0, 15).map((w) => ({ ...w, problems: w.problems.slice(0, 8) })),
  };
  // Judge only the kinds of photo in this run (development sets may be hard photos only).
  report.pass = (report.documents.clean === 0 || report.clean.exactLineRecall >= 0.9) && (stats.hard.wrong === 0 || report.hard.wrongLinesFlaggedForReview >= 0.8);
  mkdirSync(path.join("evals", "reports"), { recursive: true });
  writeFileSync(path.join("evals", "reports", `reader-photo-${setName}${quick ? "-quick" : ""}.json`), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ ...report, worst: report.worst.length }, null, 2));
  if (process.argv.includes("--show")) for (const w of worst) console.log(w.id, "\n  " + w.problems.join("\n  "));
  if (!report.pass) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) await main();
void readdirSync;
