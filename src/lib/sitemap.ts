import type { MetadataRoute } from "next";
import { GUIDES } from "@/lib/guides";
import { STATE_CODES } from "@/lib/states/schema";

/** Pages worth finding in search. Saved cases and the offline page are personal, so they're left out. */
export const SITEMAP_PAGES = [
  "/",
  "/check",
  "/letters",
  "/tools",
  "/tools/surprise-bill",
  "/tools/estimate-dispute",
  "/tools/financial-help",
  "/tools/eob",
  "/tools/codes",
  "/guides",
  "/states",
  "/how-it-works",
  "/help",
  "/about",
  "/sources",
  "/privacy",
  "/consumer-health-data",
  "/terms",
  "/disclaimer",
  "/accessibility",
];

/** Every public page, or nothing before launch (pages are noindex until then). */
export function sitemapEntries(baseUrl: string, indexingAllowed: boolean): MetadataRoute.Sitemap {
  if (!indexingAllowed) return [];
  return [
    ...SITEMAP_PAGES.map((path) => ({ url: `${baseUrl}${path === "/" ? "" : path}` })),
    ...GUIDES.map((g) => ({ url: `${baseUrl}/guides/${g.slug}`, lastModified: g.reviewed })),
    ...STATE_CODES.map((code) => ({ url: `${baseUrl}/states/${code.toLowerCase()}` })),
  ];
}
