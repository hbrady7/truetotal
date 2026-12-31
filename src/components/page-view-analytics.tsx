"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";

/** Drop query strings and fragments so a page view never carries anything about a bill. */
function stripToPath(event: BeforeSendEvent): BeforeSendEvent | null {
  if (event.type !== "pageview") return null;
  const url = new URL(event.url);
  return { ...event, url: `${url.origin}${url.pathname}` };
}

export function PageViewAnalytics() {
  return <Analytics beforeSend={stripToPath} />;
}
