/**
 * Writes the photo fixtures the end-to-end tests upload: the sample bill as a
 * clean phone photo, and as a blurry one that should prompt a retake.
 *
 *   npx tsx tests/synth/photo-fixtures.ts
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openRasterizer, type PhotoStyle } from "./photo";

const OUT = path.join("tests", "fixtures", "photos");
const base: PhotoStyle = {
  kind: "clean",
  scale: 2.4,
  angleDegrees: -0.8,
  blur: 0.2,
  brightness: 0.98,
  contrast: 1.02,
  shadow: 0.06,
  fold: false,
  noise: 2,
  jpegQuality: 0.82,
  margin: 50,
  background: "#5b5f63",
};

const rasterizer = await openRasterizer();
const pdf = readFileSync(path.join("public", "samples", "sample-bill.pdf"));
mkdirSync(OUT, { recursive: true });
const [clean] = await rasterizer.toPhotos(pdf, base);
writeFileSync(path.join(OUT, "sample-bill-photo.jpg"), clean!);
const [blurry] = await rasterizer.toPhotos(pdf, { ...base, kind: "hard", scale: 1.6, blur: 6, jpegQuality: 0.7 });
writeFileSync(path.join(OUT, "sample-bill-blurry.jpg"), blurry!);
await rasterizer.close();
console.log("Wrote", OUT);
