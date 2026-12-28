import type { Metadata } from "next";
import { PageShell } from "@/components/page-shell";
import { SampleBillFigure } from "@/components/sample-bill-figure";
import { BeingBuilt } from "@/components/coming-soon-section";

export const metadata: Metadata = {
  title: "Check my bill",
  description: "Add a photo or PDF of a medical bill and see possible mistakes, your rights and letters to fix it.",
};

export default function CheckPage() {
  return (
    <PageShell
      eyebrow="Bill checker"
      title="Check your bill"
      lede="Add your bill, check what we read, answer a few questions, and see what to do next."
      wide
    >
      <div className="grid gap-8 lg:grid-cols-2">
        <BeingBuilt what="The bill checker is being built. Soon you'll be able to add a photo or PDF of your bill here, or try the sample bill." />
        <SampleBillFigure />
      </div>
    </PageShell>
  );
}
