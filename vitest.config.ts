import path from "node:path";
import { defineConfig } from "vitest/config";

const strict = { lines: 90, statements: 90, functions: 90, branches: 85 };

export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "src") },
  },
  test: {
    include: ["tests/unit/**/*.test.ts", "tests/unit/**/*.test.tsx"],
    environment: "node",
    testTimeout: 30_000,
    coverage: {
      provider: "v8",
      include: ["src/lib/**"],
      // Browser-only code (Web Workers, canvas, the OCR engine) is covered by the end-to-end tests.
      exclude: ["src/lib/reader/worker.ts", "src/lib/reader/client.ts", "src/lib/reader/image.ts", "src/lib/reader/ocr-engine.ts"],
      reporter: ["text-summary", "json-summary"],
      // Part G: at least 90% coverage for the rules, money math and the reader's parsing.
      thresholds: {
        "src/lib/money/**": strict,
        "src/lib/rules/**": strict,
        "src/lib/reader/{tokens,columns,lines,header,kind,layout,text,index,eob,ocr,ocr-repair,preprocess}.ts": strict,
      },
    },
  },
});
