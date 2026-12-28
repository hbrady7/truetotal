#!/usr/bin/env node
// Refreshes the list of published shard files in public/data/manifest.json
// without downloading anything (used after manual edits or older manifests).
import path from "node:path";
import { indexOutput, readJson, writeJson } from "./lib.mjs";

const file = path.join("public", "data", "manifest.json");
const manifest = readJson(file);
for (const [name, entry] of Object.entries(manifest.datasets)) {
  entry.available = indexOutput(entry.path);
  console.log(name, Object.fromEntries(Object.entries(entry.available).map(([k, v]) => [k || "(top)", v.length])));
}
writeJson(file, manifest);
