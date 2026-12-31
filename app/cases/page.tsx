import type { Metadata } from "next";
import { SavedCases } from "@/components/cases/saved-cases";
import { PageShell } from "@/components/page-shell";

export const metadata: Metadata = {
  title: "Saved cases",
  description: "Bill checks you saved on this device: your plan, deadlines, notes and what you've done. They never leave this browser.",
};

export default function Page() {
  return (
    <PageShell
      title="Saved cases"
      lede="Bill checks you saved stay in this browser on this device, not on our servers. Lock one with a passcode, export it to keep a copy, or delete it any time."
      wide
    >
      <SavedCases />
    </PageShell>
  );
}
