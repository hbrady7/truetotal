import type { Metadata } from "next";
import { PageShell } from "@/components/page-shell";
import { EobExplainer } from "@/components/tools/eob-explainer";

export const metadata: Metadata = {
  title: "EOB explainer",
  description: "Understand your Explanation of Benefits: what each column means, what your plan paid, and what you really owe. Read on your device.",
};

export default function EobPage() {
  return (
    <PageShell
      eyebrow="Tools"
      title="What does your EOB mean?"
      lede="An Explanation of Benefits (EOB) from your health plan shows what it paid and what's left for you. Add yours to see each column explained, and what you really owe."
      wide
    >
      <EobExplainer />
    </PageShell>
  );
}
