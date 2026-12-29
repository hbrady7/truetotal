/**
 * Where the self-hosted OCR files live (copied from node_modules by
 * scripts/copy-assets.mjs). The folder name carries every package version, so
 * browsers can cache it forever. A unit test keeps it in step with package.json.
 */
export const OCR_VERSIONS = { tesseract: "7.0.0", core: "7.0.0", eng: "1.0.0" } as const;
export const OCR_ASSET_DIR = `ocr/${OCR_VERSIONS.tesseract}-${OCR_VERSIONS.core}-${OCR_VERSIONS.eng}`;
/**
 * The English model inside @tesseract.js-data/eng. "4.0.0_best_int" is the LSTM-only model
 * (about 3 MB); "4.0.0" adds the legacy engine we don't use (about 11 MB).
 */
export const OCR_MODEL_FOLDER = "4.0.0_best_int";
