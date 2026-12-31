/*
 * TrueTotal service worker.
 * Caches the site's own pages and static files so the bill checker works offline.
 * It never caches API responses, and it never sees bills: those stay in the
 * page's own storage and are never fetched from the network.
 * Bump VERSION when this file's caching logic changes.
 */
const VERSION = "2";
const PAGE_CACHE = `tt-pages-v${VERSION}`;
const STATIC_CACHE = `tt-static-v${VERSION}`;
const SHELL_PAGES = ["/", "/check", "/offline"];
const MAX_PAGES = 120;
const MAX_STATIC = 600;

const STATIC_PREFIXES = ["/_next/static/", "/ocr/", "/pdfjs/", "/data/", "/icons/"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const pages = await caches.open(PAGE_CACHE);
      const statics = await caches.open(STATIC_CACHE);
      await Promise.all(
        SHELL_PAGES.map(async (path) => {
          try {
            const response = await fetch(path, { cache: "reload", credentials: "same-origin" });
            if (!response.ok) return;
            await pages.put(path, response.clone());
            const html = await response.text();
            const assets = new Set(
              [...html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g)].map((match) => match[1]),
            );
            await Promise.all([...assets].map((asset) => statics.add(asset).catch(() => undefined)));
          } catch {
            // Offline during install: the page will be cached on the next visit.
          }
        }),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([PAGE_CACHE, STATIC_CACHE]);
      for (const key of await caches.keys()) {
        if (key.startsWith("tt-") && !keep.has(key)) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  // The checker can ask us to keep extra files (reader code, OCR data) for offline use.
  if (event.data && event.data.type === "cache-urls" && Array.isArray(event.data.urls)) {
    event.waitUntil(
      caches
        .open(STATIC_CACHE)
        .then((cache) =>
          Promise.all(
            event.data.urls
              .filter((url) => typeof url === "string" && url.startsWith("/") && !url.startsWith("/api/"))
              .map((url) => cache.match(url).then((hit) => hit || cache.add(url).catch(() => undefined))),
          ),
        )
        // Tell the page it can now work offline.
        .then(() => event.source && event.source.postMessage({ type: "cached" })),
    );
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/_vercel/")) return;

  if (STATIC_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) {
    event.respondWith(cacheFirst(request));
    return;
  }
  if (request.mode === "navigate") {
    event.respondWith(networkFirstPage(request, url));
  }
});

async function cacheFirst(request) {
  const cache = await caches.open(STATIC_CACHE);
  const hit = await cache.match(request, { ignoreSearch: false });
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok && response.type === "basic") {
    await cache.put(request, response.clone());
    trim(STATIC_CACHE, MAX_STATIC);
  }
  return response;
}

async function networkFirstPage(request, url) {
  const cache = await caches.open(PAGE_CACHE);
  try {
    const response = await fetch(request);
    if (response.ok && response.type === "basic") {
      await cache.put(url.pathname, response.clone());
      trim(PAGE_CACHE, MAX_PAGES);
    }
    return response;
  } catch {
    return (
      (await cache.match(url.pathname)) ||
      (await cache.match("/offline")) ||
      new Response("You're offline.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } })
    );
  }
}

async function trim(cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - maxEntries; i += 1) {
    await cache.delete(keys[i]);
  }
}
