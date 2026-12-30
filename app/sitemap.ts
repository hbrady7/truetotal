import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";
import { sitemapEntries } from "@/lib/sitemap";

// Empty until launch, when SITE.indexingAllowed turns on (pages are noindex before then).
export default function sitemap(): MetadataRoute.Sitemap {
  return sitemapEntries(SITE.url, SITE.indexingAllowed);
}
