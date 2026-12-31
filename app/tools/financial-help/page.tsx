import type { Metadata } from "next";
import { PageShell } from "@/components/page-shell";
import { FinancialHelpTool } from "@/components/tools/financial-help";

export const metadata: Metadata = {
  title: "Hospital financial help screener",
  description: "See if you might get free or lower-cost hospital care: your income against the federal poverty guidelines, your hospital's nonprofit status and your state's law.",
};

export default function FinancialHelpPage() {
  return (
    <PageShell
      eyebrow="Tools"
      title="Can you get help paying a hospital bill?"
      lede="Many hospitals give free or lower-cost care to people who can't afford their bills, sometimes called charity care. See where you stand. Everything you enter stays on this device."
      wide
    >
      <FinancialHelpTool />
    </PageShell>
  );
}
