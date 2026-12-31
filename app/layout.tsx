import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { PageViewAnalytics } from "@/components/page-view-analytics";
import { EARLY_INPUT_SCRIPT, InputRescue } from "@/components/input-rescue";
import { ServiceWorkerRegistration } from "@/components/sw-register";
import { SITE } from "@/lib/site";
import "./globals.css";

// Every page is prerendered. Only /api routes run on the server.
export const ensureStatic = "navigation";

const sans = localFont({
  src: [
    { path: "./fonts/atkinson-hyperlegible-next-latin-wght-normal.woff2", weight: "200 800", style: "normal" },
    { path: "./fonts/atkinson-hyperlegible-next-latin-wght-italic.woff2", weight: "200 800", style: "italic" },
  ],
  variable: "--font-sans-face",
  display: "swap",
  adjustFontFallback: "Arial",
});

const mono = localFont({
  src: "./fonts/atkinson-hyperlegible-mono-latin-wght-normal.woff2",
  weight: "200 800",
  variable: "--font-mono-face",
  display: "swap",
  adjustFontFallback: false,
  preload: false,
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: {
    default: "TrueTotal — check your medical bill for mistakes, free",
    template: "%s — TrueTotal",
  },
  description: SITE.description,
  applicationName: SITE.name,
  robots: SITE.indexingAllowed ? { index: true, follow: true } : { index: false, follow: false },
  openGraph: {
    type: "website",
    siteName: SITE.name,
    title: "TrueTotal — check your medical bill for mistakes, free",
    description: SITE.description,
    url: SITE.url,
  },
  formatDetection: { telephone: false, address: false, email: false },
};

export const viewport: Viewport = {
  themeColor: "#f3f6f5",
  colorScheme: "light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body className="flex min-h-dvh flex-col antialiased">
        {/* Remembers early typing until the page's scripts load (see InputRescue). */}
        <script dangerouslySetInnerHTML={{ __html: EARLY_INPUT_SCRIPT }} />
        <a href="#main" className="skip-link">
          Skip to main content
        </a>
        <SiteHeader />
        <main id="main" tabIndex={-1} className="flex-1 focus:outline-none">
          {children}
        </main>
        <SiteFooter />
        <ServiceWorkerRegistration />
        <InputRescue />
        {/* Vercel serves the analytics script only on its own deployments. */}
        {process.env.VERCEL ? <PageViewAnalytics /> : null}
      </body>
    </html>
  );
}
