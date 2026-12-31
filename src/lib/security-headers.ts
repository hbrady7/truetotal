/**
 * Security headers for every response. The site talks only to itself:
 * no third-party scripts, fonts, images, frames or API calls.
 *
 * `script-src 'unsafe-inline'` is needed because Next.js inlines page data in
 * <script> tags on static pages (nonces would force per-request rendering).
 * `'wasm-unsafe-eval'` lets the on-device OCR engine (WebAssembly) run.
 * `upgrade-insecure-requests` is only sent where the site is served over HTTPS (Vercel):
 * Safari applies it to http://127.0.0.1 too, which breaks local test servers.
 * See docs/DECISIONS.md.
 */
export function contentSecurityPolicy(isDev: boolean, httpsOnly = true): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    "connect-src 'self' blob: data:",
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(httpsOnly ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}

export function securityHeaders(options: { isDev: boolean; indexingAllowed: boolean; httpsOnly?: boolean }) {
  const headers = [
    { key: "Content-Security-Policy", value: contentSecurityPolicy(options.isDev, options.httpsOnly ?? true) },
    { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
    { key: "Referrer-Policy", value: "no-referrer" },
    {
      key: "Permissions-Policy",
      value:
        "camera=(self), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=()",
    },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  ];
  if (!options.indexingAllowed) {
    headers.push({ key: "X-Robots-Tag", value: "noindex, nofollow" });
  }
  return headers;
}
