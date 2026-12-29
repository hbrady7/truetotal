#!/usr/bin/env node
/**
 * Publishes the researched state rights files (data/states/*.json) for the
 * browser, after validating them against the schema and research rules.
 * Output: public/data/states/<version>/<CODE>.json, where the version changes
 * whenever any state file changes, so browsers never keep an old copy.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { freshDir, readSource, writeJson, writeManifest } from "./lib.mjs";

const DIR = path.join("data", "states");

/** A hash of every state file, so the published copy can be checked against the source. */
export function stateSourceHash() {
  const hash = createHash("sha256");
  for (const name of readdirSync(DIR).filter((f) => f.endsWith(".json")).sort()) {
    hash.update(name);
    hash.update(readFileSync(path.join(DIR, name)));
  }
  return hash.digest("hex");
}

if (process.argv[1]?.endsWith("states.mjs")) {
  const check = spawnSync(process.execPath, ["--import", "tsx", path.join("scripts", "data", "validate-states.ts")], { stdio: "inherit" });
  if (check.status !== 0) process.exit(check.status ?? 1);

  const source = readSource("states");
  const files = readdirSync(DIR).filter((f) => f.endsWith(".json")).sort();
  const states = files.map((f) => JSON.parse(readFileSync(path.join(DIR, f), "utf8")));
  const lastVerified = states.map((s) => s.lastVerified).sort().at(-1) ?? "none";
  const sourceHash = stateSourceHash();
  const version = `${lastVerified}-${sourceHash.slice(0, 6)}`;
  const outDir = path.join("public", "data", "states", version);
  freshDir(path.join("public", "data", "states"));
  for (const state of states) writeJson(path.join(outDir, `${state.state}.json`), state);
  console.log(`State rights: ${states.length} jurisdictions published as ${version}`);
  writeManifest("states", {
    title: source.title,
    publisher: source.publisher,
    page: source.page,
    version,
    retrieved: lastVerified,
    rows: { jurisdictions: states.length },
    files: [],
    sourceHash,
    path: `/data/states/${version}/`,
    license: source.license,
    notes: source.notes,
  });
}
