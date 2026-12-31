// Lighthouse CI on the local production build (Part G, gate 6), with Lighthouse's standard
// phone settings (a mid-range phone on a slow connection, 4x CPU slowdown).
// Total Blocking Time is reported but doesn't block (the owner's decision, 2026-12-31): it
// depends heavily on the test machine. The spec's responsiveness budget, Interaction to Next
// Paint under 200 ms, is tested directly in tests/e2e/responsiveness.spec.ts.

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
  "total-blocking-time": ["warn", { maxNumericValue: 200, ...median }],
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
        chromeFlags: "--no-sandbox --headless=new",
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
