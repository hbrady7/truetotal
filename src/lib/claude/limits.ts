/** Limits shared by the browser and the Claude routes. */
export const MAX_PAGES = 10;
/** Long edge of page images sent to Claude, in pixels, and their JPEG quality. */
export const IMAGE_LONG_EDGE = 1600;
export const IMAGE_QUALITY = 0.8;
/** All page images together stay under this, below Vercel's 4.5 MB request limit. */
export const MAX_IMAGE_BYTES = 4_000_000;
