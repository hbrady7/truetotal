/**
 * Builds the sample Explanation of Benefits people can try in the EOB
 * explainer: made-up plan payments for the sample bill's emergency visit.
 * Writes public/samples/sample-eob.pdf.
 *
 *   npx tsx tests/synth/sample-eob.ts
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { buildEob, pickEobStyle, renderEob } from "./eob";
import { Rng } from "./random";
import { sampleScenario } from "./sample";

const scenario = sampleScenario();
const rng = new Rng(20261102);
const eob = buildEob(scenario, rng, { ...pickEobStyle(new Rng(7)), font: "Helvetica", fontSize: 8.5 }, { network: "in" });
const bytes = await renderEob(eob, scenario, { banner: "SAMPLE EOB - made-up data for trying TrueTotal - not a real document" });
mkdirSync("public/samples", { recursive: true });
writeFileSync("public/samples/sample-eob.pdf", bytes);
console.log(`Wrote public/samples/sample-eob.pdf (${bytes.length} bytes, ${eob.lines.length} services)`);
