import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, securityHeaders } from "@/lib/security-headers";

describe("security headers", () => {
  it("only allows this site as a source", () => {
    const csp = contentSecurityPolicy(false);
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("connect-src 'self'");
    expect(csp).not.toMatch(/https?:\/\//);
    expect(csp).not.toContain("'unsafe-eval'");
  });

  it("upgrades insecure requests only where the site is served over HTTPS", () => {
    expect(contentSecurityPolicy(false)).toContain("upgrade-insecure-requests");
    expect(contentSecurityPolicy(false, false)).not.toContain("upgrade-insecure-requests");
    const vercel = securityHeaders({ isDev: false, indexingAllowed: true, httpsOnly: true }).find((h) => h.key === "Content-Security-Policy");
    expect(vercel?.value).toContain("upgrade-insecure-requests");
  });

  it("allows eval only in development", () => {
    expect(contentSecurityPolicy(true)).toContain("'unsafe-eval'");
  });

  it("adds noindex until indexing is allowed", () => {
    const before = securityHeaders({ isDev: false, indexingAllowed: false });
    const after = securityHeaders({ isDev: false, indexingAllowed: true });
    expect(before.some((h) => h.key === "X-Robots-Tag")).toBe(true);
    expect(after.some((h) => h.key === "X-Robots-Tag")).toBe(false);
  });
});
