import type { MetadataRoute } from "next";

// Pre-launch: crawlers may fetch pages (so they see the noindex tags) but nothing is listed.
export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: "*", allow: "/" }] };
}
