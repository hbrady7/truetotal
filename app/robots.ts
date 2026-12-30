import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

// Crawlers may fetch pages (so before launch they see the noindex tags). The sitemap is listed once
// indexing is allowed at launch.
export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: "*", allow: "/" }], ...(SITE.indexingAllowed ? { sitemap: `${SITE.url}/sitemap.xml` } : {}) };
}
