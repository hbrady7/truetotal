import type { Metadata } from "next";
import { PageShell } from "@/components/page-shell";
import { EstimateDisputeTool } from "@/components/tools/estimate-dispute";

export const metadata: Metadata = {
  title: "Good Faith Estimate checker",
  description: "Uninsured or paying yourself? Compare your bill with the provider's Good Faith Estimate. If it's $400 or more over, you can dispute it within 120 days.",
};

export default function EstimateDisputePage() {
  return (
    <PageShell
      eyebrow="Tools"
      title="Was your bill higher than your estimate?"
      lede="Check each provider's bill against its Good Faith Estimate, see your deadline, and get a summary for the dispute."
      wide
    >
      <EstimateDisputeTool />
    </PageShell>
  );
}
