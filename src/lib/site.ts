/**
 * Site-wide settings. Launch flips `indexingAllowed` to true (see docs/RUNBOOK.md).
 */
export const SITE = {
  name: "TrueTotal",
  url: "https://truetotal.vercel.app",
  description:
    "Check a US medical bill for possible mistakes, free. See what looks wrong in plain English, learn your rights, and get letters to fix it. No account. Your bill stays on your device unless you choose otherwise.",
  /** Pre-launch every page is noindex. Launch sets this to true. */
  indexingAllowed: false,
  /**
   * Operator details shown on the About, Privacy and Terms pages.
   * Placeholders until the owner provides them (docs/OWNER_TODO.md).
   */
  operator: {
    name: "[Operator name — to be added before launch]",
    contact: "[Contact address — to be added before launch]",
  },
} as const;

export type NavLink = { href: string; label: string };

export const PRIMARY_NAV: NavLink[] = [
  { href: "/check", label: "Check a bill" },
  { href: "/letters", label: "Letters" },
  { href: "/tools", label: "Tools" },
  { href: "/guides", label: "Your rights" },
  { href: "/help", label: "Help" },
];

export const FOOTER_NAV: { heading: string; links: NavLink[] }[] = [
  {
    heading: "Use TrueTotal",
    links: [
      { href: "/check", label: "Check a bill" },
      { href: "/cases", label: "Saved cases" },
      { href: "/letters", label: "Letters" },
      { href: "/tools", label: "Tools" },
      { href: "/guides", label: "Your rights" },
    ],
  },
  {
    heading: "About",
    links: [
      { href: "/how-it-works", label: "How it works" },
      { href: "/about", label: "Who made this" },
      { href: "/sources", label: "Sources and data" },
      { href: "/help", label: "Help" },
    ],
  },
  {
    heading: "Policies",
    links: [
      { href: "/privacy", label: "Privacy" },
      { href: "/consumer-health-data", label: "Consumer health data" },
      { href: "/terms", label: "Terms" },
      { href: "/disclaimer", label: "Disclaimer" },
      { href: "/accessibility", label: "Accessibility" },
    ],
  },
];
