// Viewport screenshots: node evals/.vis2.mjs <outdir> <phone|desktop> <path> [scrolls]
import { chromium, devices } from "@playwright/test";
import { spawn } from "node:child_process";
const [out, device, path, scrolls = "3"] = process.argv.slice(2);
const server = spawn("npx", ["next", "start", "-H", "127.0.0.1", "-p", "3131"], { stdio: "ignore", detached: true });
await new Promise((r) => setTimeout(r, 4500));
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage(device === "phone" ? devices["Pixel 7"] : { viewport: { width: 1280, height: 900 } });
await page.goto(`http://127.0.0.1:3131${path}`);
await page.waitForTimeout(600);
const h = page.viewportSize().height;
for (let i = 0; i < Number(scrolls); i++) {
  await page.evaluate((y) => window.scrollTo(0, y), i * h);
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${out}/${device}${path.replace(/[^a-z0-9]+/gi, "-")}-${i}.png` });
}
await browser.close();
process.kill(-server.pid, "SIGTERM");
