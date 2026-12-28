#!/usr/bin/env node
// Renders the PNG app icons from the SVG design with the local Chrome.
// Run: node scripts/make-icons.mjs
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";

const svg = readFileSync("app/icon.svg", "utf8");
// Maskable icons need full-bleed background with the artwork inside the center safe zone.
const maskable = svg
  .replace('<rect width="64" height="64" rx="14" fill="#0f5c5e"/>', '<rect width="64" height="64" fill="#0f5c5e"/><g transform="translate(6.4 6.4) scale(0.8)">')
  .replace("</svg>", "</g></svg>");

const targets = [
  { file: "public/icons/icon-192.png", size: 192, markup: svg },
  { file: "public/icons/icon-512.png", size: 512, markup: svg },
  { file: "public/icons/maskable-512.png", size: 512, markup: maskable },
  { file: "app/apple-icon.png", size: 180, markup: maskable },
];

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const t of targets) {
  await page.setViewportSize({ width: t.size, height: t.size });
  const sized = t.markup.replace("<svg ", `<svg width="${t.size}" height="${t.size}" `);
  await page.setContent(`<html><body style="margin:0;background:transparent">${sized}</body></html>`);
  await page.screenshot({ path: t.file, omitBackground: true, clip: { x: 0, y: 0, width: t.size, height: t.size } });
  console.log("wrote", t.file);
}
await browser.close();
