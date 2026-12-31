/**
 * Generates a set of synthetic bills (PDF + truth JSON).
 *
 *   npx tsx tests/synth/generate.ts --set tune --count 100 --seed 1
 *   npx tsx tests/synth/generate.ts --set holdout --count 50 --seed 900001
 *
 * Output goes to tests/fixtures/generated/<set>/ (not committed; rebuilt on demand).
 * The holdout set uses seeds we never look at while tuning the reader.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Rng } from "./random";
import { pickStyle, renderBill, type TruthDoc } from "./render";
import { buildScenario } from "./scenario";

export const SETS = {
  tune: { seed: 1, count: 100 },
  holdout: { seed: 900_001, count: 50 },
} as const;

export async function generateSet(name: string, seed: number, count: number, outDir: string): Promise<TruthDoc[]> {
  mkdirSync(outDir, { recursive: true });
  const truths: TruthDoc[] = [];
  for (let i = 0; i < count; i += 1) {
    const docSeed = seed + i;
    const scenario = buildScenario(docSeed);
    const style = pickStyle(new Rng(docSeed * 31 + 7), scenario);
    const { bytes, truth } = await renderBill(scenario, style);
    const base = path.join(outDir, scenario.id);
    writeFileSync(`${base}.pdf`, bytes);
    writeFileSync(`${base}.json`, JSON.stringify(truth, null, 2));
    truths.push(truth);
  }
  writeFileSync(path.join(outDir, "index.json"), JSON.stringify({ set: name, seed, count, ids: truths.map((t) => t.id) }, null, 2));
  return truths;
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  const set = (arg("set") ?? "tune") as keyof typeof SETS;
  const defaults = SETS[set] ?? SETS.tune;
  const seed = Number(arg("seed") ?? defaults.seed);
  const count = Number(arg("count") ?? defaults.count);
  const out = arg("out") ?? path.join("tests", "fixtures", "generated", set);
  const truths = await generateSet(set, seed, count, out);
  const layouts = truths.reduce<Record<string, number>>((acc, t) => ({ ...acc, [t.layout]: (acc[t.layout] ?? 0) + 1 }), {});
  console.log(`Generated ${truths.length} documents in ${out}`, layouts);
}
