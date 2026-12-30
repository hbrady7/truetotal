import type { Metadata } from "next";
import { PageShell } from "@/components/page-shell";
import { SurpriseBillTool } from "@/components/tools/surprise-bill";

export const metadata: Metadata = {
  title: "Surprise bill checker",
  description: "Find out if the No Surprises Act protects you from an out-of-network medical bill, what you should owe, and what to do next.",
};

export default function SurpriseBillPage() {
  return (
    <PageShell
      eyebrow="Tools"
      title="Did you get a surprise bill?"
      lede="Since 2022, a federal law, the No Surprises Act, limits what you can be billed for emergency care and some out-of-network care. Answer a few questions to see if it covers your bill."
      wide
    >
      <SurpriseBillTool />
    </PageShell>
  );
}
