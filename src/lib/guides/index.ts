import { SOURCES } from "@/lib/rules/sources";
import type { Source } from "@/lib/rules/types";
import { GUIDES } from "./library.generated";
import type { Guide, GuideCategory } from "./types";

export type { Guide, GuideBlock, GuideCategory } from "./types";
export { GUIDES };

export const CATEGORY_LABELS: Record<GuideCategory, string> = {
  bills: "Understanding your bill",
  insurance: "Insurance, Medicare and Medicaid",
  rights: "Your rights",
  help: "Getting help paying",
  debt: "Medical debt",
};

export function guideBySlug(slug: string): Guide | undefined {
  return GUIDES.find((g) => g.slug === slug);
}

export function guideSources(guide: Guide): Source[] {
  return guide.sources.map((key) => (SOURCES as Record<string, Source>)[key]!).filter(Boolean);
}

export function sourceFor(key: string): Source | undefined {
  return (SOURCES as Record<string, Source>)[key];
}
