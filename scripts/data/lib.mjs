/**
 * Shared helpers for the data jobs: download official files, verify them,
 * unzip, parse CSV, and write versioned static data with a manifest.
 * Runs in GitHub Actions (open internet) and locally.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { unzipSync } from "fflate";
import Papa from "papaparse";

export const USER_AGENT = "TrueTotal data job (free consumer bill checker; contact via GitHub repository)";

export function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

/** Downloads a file with retries. Returns the bytes. */
export async function download(url, { attempts = 4 } = {}) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(url, { headers: { "User-Agent": USER_AGENT }, redirect: "follow" });
      if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.length < 100) throw new Error(`Suspiciously small file (${bytes.length} bytes) from ${url}`);
      return bytes;
    } catch (error) {
      lastError = error;
      await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
  }
  throw lastError;
}

/** Unzips in memory and returns { name: Uint8Array } for entries matching the filter. */
export function unzip(bytes, filter = () => true) {
  const files = unzipSync(bytes, { filter: (file) => !file.name.endsWith("/") && filter(file.name) });
  return files;
}

export function decode(bytes) {
  // CMS files are mostly Windows-1252; the characters that matter to us are ASCII.
  return new TextDecoder("windows-1252").decode(bytes);
}

/** Parses CSV text into arrays of strings. */
export function parseCsv(text) {
  const result = Papa.parse(text, { skipEmptyLines: true });
  return result.data.map((row) => row.map((cell) => String(cell).trim()));
}

/** Finds the row index whose cells match the header test. */
export function findHeaderRow(rows, test) {
  const index = rows.findIndex((row) => test(row.map((c) => c.replace(/\s+/g, " ").toLowerCase())));
  if (index < 0) throw new Error("Could not find the header row");
  return index;
}

export function ensureDir(dir) {
  mkdirSync(dir, { recursive: true });
}

/** Removes an output folder and recreates it. */
export function freshDir(dir) {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
}

export function writeJson(file, value) {
  ensureDir(path.dirname(file));
  writeFileSync(file, JSON.stringify(value));
}

export function readJson(file, fallback = undefined) {
  if (!existsSync(file)) return fallback;
  return JSON.parse(readFileSync(file, "utf8"));
}

/** CMS dates look like 20270101 or 1/1/2027. Returns ISO or null. */
export function cmsDate(text) {
  const t = String(text ?? "").trim();
  if (!t || t === "*") return null;
  let m = /^(\d{4})(\d{2})(\d{2})$/.exec(t);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
  if (m) return `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
  return null;
}

/**
 * Lists the shard files a dataset published, grouped by subfolder ("" for the top level),
 * so the browser only asks for files that exist.
 */
export function indexOutput(publicPath) {
  const root = path.join("public", publicPath);
  const shards = {};
  const visit = (dir, rel) => {
    for (const name of readdirSync(dir).sort()) {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) visit(full, rel ? `${rel}/${name}` : name);
      else if (name.endsWith(".json")) (shards[rel] ??= []).push(name.slice(0, -5));
    }
  };
  if (existsSync(root)) visit(root, "");
  return shards;
}

/** Writes the dataset manifest used by the site's /sources page and the data loaders. */
export function writeManifest(dataset, manifest) {
  const file = path.join("public", "data", "manifest.json");
  const all = readJson(file, { generated: null, datasets: {} });
  all.datasets[dataset] = { ...manifest, available: indexOutput(manifest.path) };
  all.generated = new Date().toISOString().slice(0, 10);
  writeJson(file, all);
  // Keep the human-readable source record next to the job config.
  const sourceFile = path.join("data", "sources", `${dataset}.json`);
  const source = readJson(sourceFile, {});
  writeFileSync(sourceFile, JSON.stringify({ ...source, lastRun: manifest }, null, 2) + "\n");
}

export function readSource(dataset) {
  const source = readJson(path.join("data", "sources", `${dataset}.json`));
  if (!source) throw new Error(`Missing data/sources/${dataset}.json`);
  return source;
}

export function assertRange(name, value, [min, max]) {
  if (!(value >= min && value <= max)) {
    throw new Error(`${name} is ${value}, outside the expected range ${min}-${max}. Check the source file before publishing.`);
  }
}
