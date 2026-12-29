/**
 * The OCR engine (tesseract.js) for the reader worker. It loads only when a
 * photo or scanned page needs reading, from this site's own files: no CDN,
 * and nothing is stored in the browser beyond its normal HTTP cache.
 */
import { createWorker, type Worker as Engine } from "tesseract.js";
import type { OcrBlock } from "./ocr";
import { OCR_ASSET_DIR } from "./ocr-assets";
import { type GrayImage, toPgm } from "./preprocess";

/** Roughly what the first photo downloads: the engine (about 4 MB) and the English model (about 3 MB). */
export const OCR_DOWNLOAD_MB = 7;

let engine: Promise<Engine> | null = null;
let onEngineProgress: ((fraction: number) => void) | null = null;

function engineFor(): Promise<Engine> {
  if (!engine) {
    // Absolute URLs: inside a worker there is no document to resolve relative paths against.
    const base = new URL(`/${OCR_ASSET_DIR}/`, self.location.origin).href;
    engine = createWorker("eng", 1, {
      workerPath: `${base}worker.min.js`,
      corePath: `${base}core/`,
      langPath: `${base}lang`,
      workerBlobURL: false,
      cacheMethod: "none",
      gzip: true,
      logger: (m: { status: string; progress: number }) => {
        if (m.status === "recognizing text") onEngineProgress?.(m.progress);
      },
    }).catch((error: unknown) => {
      engine = null;
      throw error;
    });
  }
  return engine;
}

/** True once the engine has been started in this worker. */
export function engineStarted(): boolean {
  return engine !== null;
}

/** Reads the words on one cleaned-up page image, with their positions and confidence. */
export async function recognize(image: GrayImage, onProgress: (fraction: number) => void): Promise<OcrBlock[]> {
  const ocr = await engineFor();
  onEngineProgress = onProgress;
  try {
    // rotateAuto straightens a slightly tilted photo so its rows stay level.
    const { data } = await ocr.recognize(toPgm(image) as unknown as Blob, { rotateAuto: true }, { blocks: true, text: false });
    return (data.blocks ?? []) as unknown as OcrBlock[];
  } finally {
    onEngineProgress = null;
  }
}
