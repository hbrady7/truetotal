export type GuideBlock = { type: "h2"; text: string } | { type: "p"; text: string } | { type: "ul" | "ol"; items: string[] };

export type GuideCategory = "bills" | "insurance" | "help" | "debt" | "rights";

export type Guide = {
  slug: string;
  title: string;
  description: string;
  category: GuideCategory;
  summary: string[];
  deadlines: { label: string; when: string; source: string }[];
  /** Keys into SOURCES (src/lib/rules/sources.ts): verified official sources with the date checked. */
  sources: string[];
  related: string[];
  tool: { href: string; label: string } | null;
  reviewed: string;
  blocks: GuideBlock[];
};
