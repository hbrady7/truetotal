#!/usr/bin/env node
// Copies the browser files the on-device reader needs from node_modules into
// public/, under versioned folders, so nothing is ever loaded from a CDN.
// Runs before `next dev` and `next build`. The output is not committed.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

function version(pkg) {
  return JSON.parse(readFileSync(path.join("node_modules", pkg, "package.json"), "utf8")).version;
}

function copyInto(target, files) {
  mkdirSync(target, { recursive: true });
  for (const [from, to] of files) {
    mkdirSync(path.dirname(path.join(target, to)), { recursive: true });
    cpSync(from, path.join(target, to), { recursive: true });
  }
}

// pdf.js: the worker, standard fonts and image decoders (not the JavaScript-eval sandbox).
const pdfjsVersion = version("pdfjs-dist");
const pdfjsOut = path.join("public", "pdfjs", pdfjsVersion);
if (!existsSync(path.join(pdfjsOut, "pdf.worker.min.mjs"))) {
  rmSync(path.join("public", "pdfjs"), { recursive: true, force: true });
  const src = path.join("node_modules", "pdfjs-dist");
  const wasm = readdirSync(path.join(src, "wasm")).filter((f) => !/quickjs/i.test(f));
  copyInto(pdfjsOut, [
    [path.join(src, "build", "pdf.worker.min.mjs"), "pdf.worker.min.mjs"],
    [path.join(src, "standard_fonts"), "standard_fonts"],
    [path.join(src, "LICENSE"), "LICENSE"],
    ...wasm.map((f) => [path.join(src, "wasm", f), path.join("wasm", f)]),
  ]);
  console.log(`Copied pdf.js ${pdfjsVersion} assets to ${pdfjsOut}`);
}
// The list of pdf.js files, so the checker can ask the service worker to keep them for offline use.
const pdfjsList = path.join(pdfjsOut, "files.json");
if (!existsSync(pdfjsList)) {
  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
  const files = walk(pdfjsOut)
    .filter((f) => !f.endsWith("LICENSE") && !f.endsWith("files.json"))
    .map((f) => `/${path.relative("public", f).split(path.sep).join("/")}`);
  writeFileSync(pdfjsList, JSON.stringify(files));
}

// tesseract.js: its worker, the LSTM-only WebAssembly cores (with and without SIMD) and the
// fast English model. The folder name must match OCR_ASSET_DIR in src/lib/reader/ocr-assets.ts.
const ocrDir = `${version("tesseract.js")}-${version("tesseract.js-core")}-${version("@tesseract.js-data/eng")}`;
const ocrOut = path.join("public", "ocr", ocrDir);
if (!existsSync(path.join(ocrOut, "lang", "eng.traineddata.gz"))) {
  rmSync(path.join("public", "ocr"), { recursive: true, force: true });
  const tess = path.join("node_modules", "tesseract.js");
  const core = path.join("node_modules", "tesseract.js-core");
  const cores = readdirSync(core).filter((f) => /-lstm\.wasm\.js$/.test(f));
  copyInto(ocrOut, [
    [path.join(tess, "dist", "worker.min.js"), "worker.min.js"],
    [path.join(tess, "LICENSE.md"), "LICENSE.md"],
    ...cores.map((f) => [path.join(core, f), path.join("core", f)]),
    [path.join(core, "LICENSE"), path.join("core", "LICENSE")],
    // "4.0.0_best_int" is the LSTM-only model (about 3 MB), matching OCR_MODEL_FOLDER.
    [path.join("node_modules", "@tesseract.js-data", "eng", "4.0.0_best_int", "eng.traineddata.gz"), path.join("lang", "eng.traineddata.gz")],
  ]);
  console.log(`Copied tesseract.js ${ocrDir} assets to ${ocrOut}`);
}
