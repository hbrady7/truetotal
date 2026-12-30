// Local screenshot helper: node evals/.shot.mjs <outdir> <device:phone|desktop> <path>...
import { chromium, devices } from "@playwright/test";
import { spawn } from "node:child_process";
const [out, device, ...paths] = process.argv.slice(2);
const server = spawn("npx", ["next", "start", "-H", "127.0.0.1", "-p", "3126"], { stdio: "ignore", detached: false });
await new Promise((r) => setTimeout(r, 4000));
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage(device === "phone" ? devices["Pixel 7"] : { viewport: { width: 1280, height: 900 } });
for (const p of paths) {
  await page.goto(`http://127.0.0.1:3126${p}`);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/${device}${p.replace(/[^a-z0-9]+/gi, "-")}.png`, fullPage: true });
}
await browser.close();
server.kill("SIGTERM");
