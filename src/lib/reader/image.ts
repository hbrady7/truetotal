/**
 * Browser-only image helpers for the reader worker: decodes photos (turned the
 * right way up from their camera data) and scanned PDF pages into grayscale
 * pixels for the shared clean-up code in preprocess.ts.
 */
import { photoQuality, toGray, type PhotoQuality } from "./ocr";
import { type GrayImage, targetSize } from "./preprocess";

/** Size photos are checked for blur and darkness at, so the thresholds don't depend on the camera. */
export const QUALITY_LONG_EDGE = 1200;

export class UnsupportedImageError extends Error {}

function canvas(width: number, height: number) {
  const c = new OffscreenCanvas(width, height);
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new UnsupportedImageError("No 2D canvas");
  return { c, ctx };
}

async function bitmapFrom(data: ArrayBuffer): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(new Blob([data]), { imageOrientation: "from-image" });
  } catch {
    throw new UnsupportedImageError("This browser can't open this kind of image");
  }
}

function grayFrom(bitmap: ImageBitmap, width: number, height: number): GrayImage {
  const { ctx } = canvas(width, height);
  // Transparent areas (screenshots, PNGs) should read as white paper, not black.
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, width, height);
  return { data: toGray(ctx.getImageData(0, 0, width, height).data), width, height };
}

/** Decodes a photo at the size the OCR reads best. */
export async function decodePhoto(data: ArrayBuffer): Promise<GrayImage> {
  const bitmap = await bitmapFrom(data);
  try {
    const size = targetSize(bitmap.width, bitmap.height);
    return grayFrom(bitmap, size.width, size.height);
  } finally {
    bitmap.close();
  }
}

/** Checks a photo for blur and darkness, at a fixed size. */
export async function checkPhoto(data: ArrayBuffer): Promise<PhotoQuality> {
  const bitmap = await bitmapFrom(data);
  try {
    const scale = Math.min(1, QUALITY_LONG_EDGE / Math.max(bitmap.width, bitmap.height));
    const img = grayFrom(bitmap, Math.max(1, Math.round(bitmap.width * scale)), Math.max(1, Math.round(bitmap.height * scale)));
    return photoQuality(img.data, img.width, img.height);
  } finally {
    bitmap.close();
  }
}

/** The small part of a pdf.js page this module needs. */
export type RenderablePage = {
  getViewport(params: { scale: number }): { width: number; height: number };
  render(params: { canvas: unknown; viewport: unknown; background?: string }): { promise: Promise<void> };
};

/** Renders a scanned PDF page to grayscale at the size the OCR reads best. */
export async function renderPdfPage(page: RenderablePage): Promise<GrayImage> {
  const base = page.getViewport({ scale: 1 });
  const { scale } = targetSize(base.width, base.height);
  // targetSize enlarges small images up to 2×; PDF pages in points need more (a letter page is 792 points tall).
  const finalScale = Math.min(4, Math.max(scale, 2400 / Math.max(base.width, base.height)));
  const viewport = page.getViewport({ scale: finalScale });
  const width = Math.ceil(viewport.width);
  const height = Math.ceil(viewport.height);
  const { c, ctx } = canvas(width, height);
  await page.render({ canvas: c, viewport, background: "#ffffff" }).promise;
  return { data: toGray(ctx.getImageData(0, 0, width, height).data), width, height };
}

/** Encodes bytes as base64 without building one huge string at a time. */
export function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

/** A page image for the Claude reader: scaled so its long edge is at most `longEdge`, as a JPEG. */
async function jpegFrom(source: ImageBitmap | OffscreenCanvas, width: number, height: number, longEdge: number, quality: number): Promise<Uint8Array> {
  const scale = Math.min(1, longEdge / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const { c, ctx } = canvas(w, h);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, w, h);
  return new Uint8Array(await (await c.convertToBlob({ type: "image/jpeg", quality })).arrayBuffer());
}

export async function photoJpeg(data: ArrayBuffer, longEdge: number, quality: number): Promise<Uint8Array> {
  const bitmap = await bitmapFrom(data);
  try {
    return await jpegFrom(bitmap, bitmap.width, bitmap.height, longEdge, quality);
  } finally {
    bitmap.close();
  }
}

export async function pdfPageJpeg(page: RenderablePage, longEdge: number, quality: number): Promise<Uint8Array> {
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: longEdge / Math.max(base.width, base.height) });
  const width = Math.ceil(viewport.width);
  const height = Math.ceil(viewport.height);
  const { c } = canvas(width, height);
  await page.render({ canvas: c, viewport, background: "#ffffff" }).promise;
  return jpegFrom(c, width, height, longEdge, quality);
}
