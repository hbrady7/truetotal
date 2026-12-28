import type { Metadata } from "next";
import { PageShell } from "@/components/page-shell";
import { BeingBuilt } from "@/components/coming-soon-section";

export const metadata: Metadata = {
  title: "Saved cases",
  description: "Cases you save on this device.",
};

export default function Page() {
  return (
    <PageShell title="Saved cases" wide>
      <BeingBuilt what="Cases you save will appear here. They stay on this device, and you can lock them with a passcode or delete them any time." />
    </PageShell>
  );
}
