import type { NextConfig } from "next";
import { securityHeaders } from "./src/lib/security-headers";
import { SITE } from "./src/lib/site";

const isDev = process.env.NODE_ENV === "development";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        // Vercel always serves HTTPS; local builds (tests) are plain HTTP.
        headers: securityHeaders({ isDev, indexingAllowed: SITE.indexingAllowed, httpsOnly: process.env.VERCEL === "1" }),
      },
      {
        // Reader files live in folders named by version, so they never change once published.
        source: "/:dir(pdfjs|ocr|search)/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        // The service worker must always be re-checked so updates reach people quickly.
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
    ];
  },
};

export default nextConfig;
