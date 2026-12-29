#!/usr/bin/env node
/**
 * Lighthouse slows the CPU down to emulate a phone, but its default 4x slowdown
 * assumes a high-end desktop. A fast laptop then emulates a phone that's too
 * fast, and a slower CI runner one that's too slow. So before every Lighthouse
 * run we measure this machine's Lighthouse "benchmarkIndex" and pick the
 * slowdown that emulates the same mid-tier phone everywhere (Part G gate 6,
 * D.6 "a mid-range phone"), using the formula from Lighthouse's CPU throttling
 * calculator (Lighthouse docs/throttling.md, "Calibrating the CPU slowdown").
 *
 * Writes node_modules/.cache/lighthouse-calibration.json, read by lighthouserc.cjs.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

export const CALIBRATION_FILE = path.join("node_modules", ".cache", "lighthouse-calibration.json");

/** The multiplier that emulates Lighthouse's mid-tier mobile device from a host's benchmarkIndex. */
export function multiplierFor(benchmarkIndex) {
  if (!Number.isFinite(benchmarkIndex)) return null;
  if (benchmarkIndex >= 1300) return 3 + (benchmarkIndex - 1300) / 233;
  if (benchmarkIndex >= 800) return 2 + (benchmarkIndex - 800) / 500;
  if (benchmarkIndex >= 150) return 1 + (benchmarkIndex - 150) / 650;
  return null;
}

/** Runs a command without blocking this process, so the page server below keeps answering. */
function run(command, args) {
  return new Promise((resolve) => {
    const child = spawn(command, args, { stdio: ["ignore", "ignore", "inherit"] });
    child.on("close", (code) => resolve(code));
    child.on("error", () => resolve(1));
  });
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

async function main() {
  const cli = path.join(process.cwd(), "node_modules", "lighthouse", "cli", "index.js");
  if (!existsSync(cli)) throw new Error("Lighthouse isn't installed (run npm ci).");
  const server = http.createServer((_req, res) => {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end('<!doctype html><html lang="en"><title>Calibration</title><p>Measuring this machine.</p></html>');
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const tmp = mkdtempSync(path.join(os.tmpdir(), "tt-lh-calibrate-"));
  const measured = [];
  try {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const out = path.join(tmp, `run-${attempt}.json`);
      const code = await run(process.execPath, [
        cli,
        `http://127.0.0.1:${port}/`,
        "--quiet",
        "--output=json",
        `--output-path=${out}`,
        "--only-audits=first-contentful-paint",
        "--chrome-flags=--headless=new --no-sandbox",
      ]);
      if (code !== 0 || !existsSync(out)) throw new Error("Lighthouse couldn't run to measure this machine.");
      measured.push(JSON.parse(readFileSync(out, "utf8")).environment.benchmarkIndex);
    }
  } finally {
    server.close();
    rmSync(tmp, { recursive: true, force: true });
  }
  const benchmarkIndex = Math.round(median(measured));
  const raw = multiplierFor(benchmarkIndex);
  if (raw === null) throw new Error(`This machine is too slow to emulate a mid-tier phone (benchmarkIndex ${benchmarkIndex}).`);
  const multiplier = Math.round(raw * 10) / 10;
  mkdirSync(path.dirname(CALIBRATION_FILE), { recursive: true });
  writeFileSync(CALIBRATION_FILE, JSON.stringify({ benchmarkIndex, measured, multiplier, at: new Date().toISOString() }, null, 2));
  console.log(`Lighthouse CPU calibration: benchmarkIndex ${benchmarkIndex} (runs: ${measured.join(", ")}) -> cpuSlowdownMultiplier ${multiplier}`);
}

if (process.argv[1]?.endsWith("lighthouse-calibrate.mjs")) await main();
