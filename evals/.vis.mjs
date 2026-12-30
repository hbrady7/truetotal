// Local visual pass: node evals/.vis.mjs <outdir> <phone|desktop>
import { chromium, devices } from "@playwright/test";
import { spawn } from "node:child_process";
const [out, device] = process.argv.slice(2);
const server = spawn("npx", ["next", "start", "-H", "127.0.0.1", "-p", "3130"], { stdio: "ignore", detached: true });
await new Promise((r) => setTimeout(r, 4500));
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage(device === "phone" ? devices["Pixel 7"] : { viewport: { width: 1280, height: 900 } });
const base = "http://127.0.0.1:3130";
const shot = async (name) => { await page.waitForTimeout(400); await page.screenshot({ path: `${out}/${device}-${name}.png`, fullPage: true }); };
try {
  await page.goto(`${base}/check`); await shot("1-add");
  await page.goto(`${base}/check?sample=1`);
  await page.getByRole("heading", { level: 1, name: "Check what we read" }).waitFor({ timeout: 30000 }); await shot("2-review");
  await page.getByRole("button", { name: "This looks right, continue" }).click();
  await page.getByRole("heading", { level: 1, name: "A few questions" }).waitFor(); await shot("3-questions");
  await page.getByRole("button", { name: "See what we found", exact: true }).click();
  await page.getByRole("heading", { level: 1, name: "What we found" }).waitFor({ timeout: 30000 }); await shot("4-results");
  await page.getByRole("button", { name: /See your plan and letters/ }).first().click();
  await page.getByRole("heading", { level: 1, name: "Take action" }).waitFor({ timeout: 30000 }); await shot("5-act");
  for (const p of ["/cases", "/letters", "/nope"]) { await page.goto(base + p); await shot(p.slice(1)); }
} catch (e) { console.error(String(e).slice(0, 300)); }
await browser.close();
process.kill(-server.pid, "SIGTERM");
