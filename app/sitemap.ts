import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";
import { sitemapEntries } from "@/lib/sitemap";

// Every public page, guide and state (empty whenever SITE.indexingAllowed is off).
export default function sitemap(): MetadataRoute.Sitemap {
  return sitemapEntries(SITE.url, SITE.indexingAllowed);
}
