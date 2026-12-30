import type { Metadata } from "next";
import { PageShell } from "@/components/page-shell";
import { CodeLookup } from "@/components/tools/code-lookup";

export const metadata: Metadata = {
  title: "Billing code lookup",
  description: "Look up a CPT, HCPCS or revenue code from a medical bill: what it means in plain English, what Medicare pays, and the coding limits that apply.",
};

export default function CodeLookupPage() {
  return (
    <PageShell
      eyebrow="Tools"
      title="Look up a billing code"
      lede="Type a code from your bill, or describe the service. See what it means in plain English, what Medicare pays for it, and Medicare's coding limits. It runs on this device."
      wide
    >
      <CodeLookup />
    </PageShell>
  );
}
