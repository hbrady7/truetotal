import type { Metadata } from "next";
import { PageShell } from "@/components/page-shell";
import { BeingBuilt } from "@/components/coming-soon-section";

export const metadata: Metadata = {
  title: "Letters",
  description: "Letters to fix a medical bill.",
};

export default function Page() {
  return (
    <PageShell title="Letters" wide>
      <BeingBuilt what="You'll be able to write letters here, like asking for an itemized bill or disputing a charge, even without adding a bill." />
    </PageShell>
  );
}
