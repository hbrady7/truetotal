// Lighthouse CI on the local production build (Part G, gate 6).
// `is-crawlable` is skipped so SEO is measured as if indexing were allowed:
// pre-launch pages are deliberately noindex.
const fs = process.getBuiltinModule("node:fs");
const path = process.getBuiltinModule("node:path");

// The CPU slowdown that emulates a mid-tier phone on this machine, measured by
// scripts/lighthouse-calibrate.mjs just before the run (`npm run test:lighthouse`).
let calibration = null;
try {
  calibration = JSON.parse(fs.readFileSync(path.join("node_modules", ".cache", "lighthouse-calibration.json"), "utf8"));
} catch {
  console.warn("No Lighthouse CPU calibration found; using Lighthouse's default 4x slowdown. Run `npm run test:lighthouse`.");
}

const PORT = 3200;
// LIGHTHOUSE_URL checks a running site (the weekly check of the live site) instead of a local build.
const live = process.env.LIGHTHOUSE_URL?.replace(/\/$/, "");
const base = live ?? `http://127.0.0.1:${PORT}`;
const pages = ["/", "/how-it-works", "/privacy", "/check", "/help"];

// Timing metrics vary from run to run, so each page runs three times and the median is scored.
const median = { aggregationMethod: "median" };
const categoryAssertions = {
  "categories:performance": ["error", { minScore: 0.9, ...median }],
  "categories:accessibility": ["error", { minScore: 1, ...median }],
  "categories:best-practices": ["error", { minScore: 0.95, ...median }],
  "categories:seo": ["error", { minScore: 0.95, ...median }],
  "largest-contentful-paint": ["error", { maxNumericValue: 2000, ...median }],
  "cumulative-layout-shift": ["error", { maxNumericValue: 0.05, ...median }],
  "total-blocking-time": ["error", { maxNumericValue: 200, ...median }],
};

module.exports = {
  ci: {
    collect: {
      ...(live ? {} : { startServerCommand: `npx next start -H 127.0.0.1 -p ${PORT}`, startServerReadyPattern: "Ready" }),
      // The first visit after the server starts is slow for reasons unrelated to the site,
      // so a throwaway warm-up visit comes first and is not scored.
      url: [`${base}/?warmup`, ...pages.map((p) => base + p)],
      numberOfRuns: 3,
      settings: {
        skipAudits: ["is-crawlable"],
        chromeFlags: "--no-sandbox --headless=new",
        ...(calibration ? { throttling: { cpuSlowdownMultiplier: calibration.multiplier } } : {}),
      },
    },
    assert: {
      assertMatrix: [
        { matchingUrlPattern: "^((?!warmup).)*$", assertions: categoryAssertions },
        {
          // Home page budget: under 150 KB of compressed JavaScript.
          matchingUrlPattern: `^${base}/$`,
          assertions: { "resource-summary:script:size": ["error", { maxNumericValue: 153600, ...median }] },
        },
      ],
    },
    upload: { target: "filesystem", outputDir: ".lighthouseci" },
  },
};
