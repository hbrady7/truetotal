/**
 * Cleans up a photo of a bill before OCR: evens out shadows and uneven light,
 * stretches the contrast and sizes it for reading. Works on grayscale pixels
 * (one byte each), so the same code runs in the browser and in the Node evals.
 */

export type GrayImage = { data: Uint8ClampedArray; width: number; height: number };

/** Long edge to read at. Phone photos are bigger; smaller ones are enlarged so small print stays readable. */
export const TARGET_LONG_EDGE = 2400;
export const MIN_LONG_EDGE = 1800;
export const MAX_LONG_EDGE = 3200;

/** The size to draw a photo at before reading it. */
export function targetSize(width: number, height: number): { width: number; height: number; scale: number } {
  const long = Math.max(width, height);
  let scale = 1;
  if (long > MAX_LONG_EDGE) scale = TARGET_LONG_EDGE / long;
  else if (long < MIN_LONG_EDGE) scale = Math.min(2, TARGET_LONG_EDGE / long);
  return { width: Math.round(width * scale), height: Math.round(height * scale), scale };
}

/** Bilinear resize of a grayscale image. */
export function resizeGray(img: GrayImage, width: number, height: number): GrayImage {
  if (width === img.width && height === img.height) return img;
  const out = new Uint8ClampedArray(width * height);
  const sx = img.width / width;
  const sy = img.height / height;
  for (let y = 0; y < height; y += 1) {
    const fy = Math.min(img.height - 1, Math.max(0, (y + 0.5) * sy - 0.5));
    const y0 = Math.floor(fy);
    const y1 = Math.min(img.height - 1, y0 + 1);
    const wy = fy - y0;
    for (let x = 0; x < width; x += 1) {
      const fx = Math.min(img.width - 1, Math.max(0, (x + 0.5) * sx - 0.5));
      const x0 = Math.floor(fx);
      const x1 = Math.min(img.width - 1, x0 + 1);
      const wx = fx - x0;
      const top = img.data[y0 * img.width + x0]! * (1 - wx) + img.data[y0 * img.width + x1]! * wx;
      const bottom = img.data[y1 * img.width + x0]! * (1 - wx) + img.data[y1 * img.width + x1]! * wx;
      out[y * width + x] = top * (1 - wy) + bottom * wy;
    }
  }
  return { data: out, width, height };
}

/**
 * Estimates the paper's brightness around every pixel (the brightest values in
 * each block, smoothed), then divides it out. Shadows, gradients and gray paper
 * all become white, and the ink stays dark.
 */
export function flattenBackground(img: GrayImage): GrayImage {
  const { width, height, data } = img;
  const block = Math.max(16, Math.round(Math.max(width, height) / 48));
  const bw = Math.ceil(width / block);
  const bh = Math.ceil(height / block);
  const grid = new Float32Array(bw * bh);
  const histogram = new Uint32Array(256);
  for (let by = 0; by < bh; by += 1) {
    for (let bx = 0; bx < bw; bx += 1) {
      histogram.fill(0);
      let count = 0;
      for (let y = by * block; y < Math.min(height, (by + 1) * block); y += 2) {
        for (let x = bx * block; x < Math.min(width, (bx + 1) * block); x += 2) {
          histogram[data[y * width + x]!]! += 1;
          count += 1;
        }
      }
      // The 90th percentile: paper, not the odd bright speck.
      let seen = 0;
      let value = 255;
      for (let v = 255; v >= 0; v -= 1) {
        seen += histogram[v]!;
        if (seen >= count * 0.1) {
          value = v;
          break;
        }
      }
      grid[by * bw + bx] = value;
    }
  }
  // Blocks that are mostly ink (a dark logo or a shaded row) would look like dark paper: take the brightest neighbor.
  const smoothed = new Float32Array(grid.length);
  for (let by = 0; by < bh; by += 1) {
    for (let bx = 0; bx < bw; bx += 1) {
      let best = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const ny = by + dy;
          const nx = bx + dx;
          if (ny >= 0 && ny < bh && nx >= 0 && nx < bw) best = Math.max(best, grid[ny * bw + nx]!);
        }
      }
      smoothed[by * bw + bx] = Math.max(24, best);
    }
  }
  const out = new Uint8ClampedArray(width * height);
  for (let y = 0; y < height; y += 1) {
    const gy = Math.min(bh - 1, Math.max(0, y / block - 0.5));
    const y0 = Math.floor(gy);
    const y1 = Math.min(bh - 1, y0 + 1);
    const wy = gy - y0;
    for (let x = 0; x < width; x += 1) {
      const gx = Math.min(bw - 1, Math.max(0, x / block - 0.5));
      const x0 = Math.floor(gx);
      const x1 = Math.min(bw - 1, x0 + 1);
      const wx = gx - x0;
      const bg =
        (smoothed[y0 * bw + x0]! * (1 - wx) + smoothed[y0 * bw + x1]! * wx) * (1 - wy) +
        (smoothed[y1 * bw + x0]! * (1 - wx) + smoothed[y1 * bw + x1]! * wx) * wy;
      out[y * width + x] = (data[y * width + x]! * 255) / bg;
    }
  }
  return { data: out, width, height };
}

/** Stretches the darkest ink to black, keeping paper white. */
export function stretchContrast(img: GrayImage): GrayImage {
  const histogram = new Uint32Array(256);
  for (let i = 0; i < img.data.length; i += 1) histogram[img.data[i]!]! += 1;
  let seen = 0;
  let dark = 0;
  for (let v = 0; v < 256; v += 1) {
    seen += histogram[v]!;
    if (seen >= img.data.length * 0.005) {
      dark = v;
      break;
    }
  }
  dark = Math.min(dark, 140);
  const white = 235;
  const out = new Uint8ClampedArray(img.data.length);
  const range = Math.max(1, white - dark);
  for (let i = 0; i < img.data.length; i += 1) out[i] = ((img.data[i]! - dark) * 255) / range;
  return { data: out, width: img.width, height: img.height };
}

/** All the clean-up steps, in order. */
export function preprocess(img: GrayImage): GrayImage {
  const size = targetSize(img.width, img.height);
  return stretchContrast(flattenBackground(resizeGray(img, size.width, size.height)));
}

/** Encodes a grayscale image as a binary PGM file, which the OCR engine reads directly. */
export function toPgm(img: GrayImage): Uint8Array {
  const header = new TextEncoder().encode(`P5\n${img.width} ${img.height}\n255\n`);
  const out = new Uint8Array(header.length + img.data.length);
  out.set(header, 0);
  out.set(img.data, header.length);
  return out;
}
