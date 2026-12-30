/**
 * Generator version 2: turns synthetic bill PDFs into photo-like images, the
 * way a phone would capture them (paper on a desk, a slight tilt, uneven
 * light, blur, noise, an occasional fold and JPEG compression). Rendering
 * happens in headless Chrome so the canvas behaves like a real browser.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { chromium, type Browser, type Page } from "@playwright/test";
import { Rng } from "./random";

export type PhotoKind = "clean" | "hard";

export type PhotoStyle = {
  kind: PhotoKind;
  /** Pixels per PDF point (a phone photo downscaled to about 2,200 pixels on the long edge is about 2.8). */
  scale: number;
  angleDegrees: number;
  blur: number;
  brightness: number;
  contrast: number;
  /** 0–1: how dark the shadow across one side of the page is. */
  shadow: number;
  fold: boolean;
  noise: number;
  jpegQuality: number;
  margin: number;
  background: string;
};

export function pickPhotoStyle(rng: Rng, kind: PhotoKind): PhotoStyle {
  const hard = kind === "hard";
  return {
    kind,
    scale: hard ? 2.1 + rng.int(0, 5) / 10 : 2.6 + rng.int(0, 4) / 10,
    angleDegrees: (rng.chance(0.5) ? -1 : 1) * (hard ? 1.5 + rng.int(0, 25) / 10 : rng.int(0, 12) / 10),
    blur: hard ? 0.6 + rng.int(0, 6) / 10 : rng.int(0, 3) / 10,
    brightness: hard ? 0.72 + rng.int(0, 15) / 100 : 0.96 + rng.int(0, 8) / 100,
    contrast: hard ? 0.78 + rng.int(0, 12) / 100 : 0.98 + rng.int(0, 12) / 100,
    shadow: hard ? 0.2 + rng.int(0, 20) / 100 : rng.int(0, 10) / 100,
    fold: hard && rng.chance(0.5),
    noise: hard ? 8 + rng.int(0, 8) : rng.int(0, 4),
    jpegQuality: hard ? 0.55 + rng.int(0, 15) / 100 : 0.84 + rng.int(0, 8) / 100,
    margin: rng.int(30, 90),
    background: rng.pick(["#7d6b57", "#5b5f63", "#9a8f80", "#3f4448", "#b6aa98"]),
  };
}

const PDFJS = path.join(process.cwd(), "node_modules", "pdfjs-dist", "build");
const FONTS = path.join(process.cwd(), "node_modules", "pdfjs-dist", "standard_fonts");

export type Rasterizer = { toPhotos(pdf: Uint8Array, style: PhotoStyle): Promise<Buffer[]>; close(): Promise<void> };

export async function openRasterizer(): Promise<Rasterizer> {
  const browser: Browser = await chromium.launch({ channel: "chrome" });
  const page: Page = await browser.newPage();
  await page.route("http://synth.local/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/index.html") return route.fulfill({ contentType: "text/html", body: "<!doctype html><title>synth</title>" });
    // pdf.js's own copies of the standard fonts, so photos look the same on every computer.
    if (url.pathname.startsWith("/standard_fonts/")) {
      const name = path.basename(url.pathname);
      return route.fulfill({ contentType: "application/octet-stream", body: readFileSync(path.join(FONTS, name)) });
    }
    const file = url.pathname === "/pdf.mjs" ? "pdf.min.mjs" : url.pathname === "/pdf.worker.mjs" ? "pdf.worker.min.mjs" : null;
    if (!file) return route.fulfill({ status: 404, body: "" });
    return route.fulfill({ contentType: "text/javascript", body: readFileSync(path.join(PDFJS, file)) });
  });
  await page.goto("http://synth.local/index.html");

  return {
    async toPhotos(pdf, style) {
      const urls = await page.evaluate(
        async ({ data, style: s }) => {
          const pdfjs = await import("http://synth.local/pdf.mjs" as string);
          pdfjs.GlobalWorkerOptions.workerSrc = "http://synth.local/pdf.worker.mjs";
          const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
          const task = pdfjs.getDocument({ data: bytes, standardFontDataUrl: "http://synth.local/standard_fonts/", useSystemFonts: false });
          const doc = await task.promise;
          const out: string[] = [];
          for (let n = 1; n <= doc.numPages; n += 1) {
            const pdfPage = await doc.getPage(n);
            const viewport = pdfPage.getViewport({ scale: s.scale });
            const paper = document.createElement("canvas");
            paper.width = Math.ceil(viewport.width);
            paper.height = Math.ceil(viewport.height);
            await pdfPage.render({ canvas: paper, viewport }).promise;

            const photo = document.createElement("canvas");
            photo.width = paper.width + s.margin * 2;
            photo.height = paper.height + s.margin * 2;
            const ctx = photo.getContext("2d")!;
            ctx.fillStyle = s.background;
            ctx.fillRect(0, 0, photo.width, photo.height);
            ctx.save();
            ctx.translate(photo.width / 2, photo.height / 2);
            ctx.rotate((s.angleDegrees * Math.PI) / 180);
            ctx.filter = `blur(${s.blur}px) brightness(${s.brightness}) contrast(${s.contrast})`;
            ctx.drawImage(paper, -paper.width / 2, -paper.height / 2);
            ctx.restore();
            ctx.filter = "none";
            if (s.shadow > 0) {
              const g = ctx.createLinearGradient(0, 0, photo.width, photo.height * 0.4);
              g.addColorStop(0, `rgba(0,0,0,${s.shadow})`);
              g.addColorStop(0.6, "rgba(0,0,0,0)");
              ctx.fillStyle = g;
              ctx.fillRect(0, 0, photo.width, photo.height);
            }
            if (s.fold) {
              const y = photo.height * (0.35 + (n % 3) * 0.12);
              ctx.fillStyle = "rgba(255,255,255,0.35)";
              ctx.fillRect(0, y, photo.width, 3);
              ctx.fillStyle = "rgba(0,0,0,0.18)";
              ctx.fillRect(0, y + 3, photo.width, 2);
            }
            if (s.noise > 0) {
              const img = ctx.getImageData(0, 0, photo.width, photo.height);
              let seed = n * 9301 + 49297;
              for (let i = 0; i < img.data.length; i += 4) {
                seed = (seed * 9301 + 49297) % 233280;
                const d = (seed / 233280 - 0.5) * 2 * s.noise;
                img.data[i] = img.data[i]! + d;
                img.data[i + 1] = img.data[i + 1]! + d;
                img.data[i + 2] = img.data[i + 2]! + d;
              }
              ctx.putImageData(img, 0, 0);
            }
            out.push(photo.toDataURL("image/jpeg", s.jpegQuality));
          }
          await task.destroy();
          return out;
        },
        { data: Buffer.from(pdf).toString("base64"), style },
      );
      return urls.map((u) => Buffer.from(u.slice(u.indexOf(",") + 1), "base64"));
    },
    async close() {
      await browser.close();
    },
  };
}
