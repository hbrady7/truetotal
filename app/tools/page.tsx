import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "@/components/page-shell";

export const metadata: Metadata = {
  title: "Tools",
  description: "Free tools for medical bills: check a surprise bill, compare a bill with a Good Faith Estimate, see if you qualify for financial help, read an EOB, and look up billing codes.",
};

const TOOLS = [
  { href: "/tools/surprise-bill", title: "Surprise bill checker", text: "Got an out-of-network bill for emergency care, or from a doctor you didn't choose? See if the No Surprises Act protects you." },
  { href: "/tools/estimate-dispute", title: "Good Faith Estimate checker", text: "Uninsured or paying yourself? If a bill is $400 or more over your estimate, you can dispute it." },
  { href: "/tools/financial-help", title: "Financial help screener", text: "See if you might get free or lower-cost hospital care, based on your income, your hospital and your state." },
  { href: "/tools/eob", title: "EOB explainer", text: "Understand your Explanation of Benefits: what each column means and what you really owe." },
  { href: "/tools/codes", title: "Billing code lookup", text: "What a code on your bill means, what Medicare pays for it, and the coding limits that apply." },
  { href: "/letters", title: "Letters and phone scripts", text: "Ready-to-send letters to ask for an itemized bill, dispute a charge, appeal a denial and more." },
];

export default function ToolsPage() {
  return (
    <PageShell
      eyebrow="Tools"
      title="Tools for medical bills"
      lede="Each tool works on its own, without uploading a bill. Everything you type stays on this device."
      wide
    >
      <ul className="grid gap-4 md:grid-cols-2">
        {TOOLS.map((t) => (
          <li key={t.href}>
            <Link href={t.href} className="card flex h-full flex-col p-5 no-underline hover:border-primary">
              <span className="text-xl font-bold text-primary">{t.title}</span>
              <span className="mt-2 text-ink">{t.text}</span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="mt-10 rounded-lg bg-primary-faint p-6">
        <h2 className="text-xl font-bold">Have the bill itself?</h2>
        <p className="mt-2">The bill checker reads it line by line and runs every check at once.</p>
        <Link href="/check" className="btn btn-primary mt-4">
          Check my bill
        </Link>
      </div>
    </PageShell>
  );
}
