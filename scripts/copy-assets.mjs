#!/usr/bin/env node
// Copies the browser files the on-device reader needs from node_modules into
// public/, under versioned folders, so nothing is ever loaded from a CDN.
// Runs before `next dev` and `next build`. The output is not committed.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from "node:fs";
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
