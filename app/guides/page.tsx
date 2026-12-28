import type { Metadata } from "next";
import { PageShell } from "@/components/page-shell";
import { BeingBuilt } from "@/components/coming-soon-section";

export const metadata: Metadata = {
  title: "Your rights",
  description: "Guides to your rights.",
};

export default function Page() {
  return (
    <PageShell title="Your rights" wide>
      <BeingBuilt what="Plain-English guides to your rights with medical bills, with official sources and deadlines, plus a page for every state." />
    </PageShell>
  );
}
