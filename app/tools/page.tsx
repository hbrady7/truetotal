import type { Metadata } from "next";
import { PageShell } from "@/components/page-shell";
import { BeingBuilt } from "@/components/coming-soon-section";

export const metadata: Metadata = {
  title: "Tools",
  description: "Tools for medical bills.",
};

export default function Page() {
  return (
    <PageShell title="Tools" wide>
      <BeingBuilt what="Tools to check a surprise bill, compare a bill with a Good Faith Estimate, see if you qualify for financial help, read an EOB, and look up billing codes." />
    </PageShell>
  );
}
