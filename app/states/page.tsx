import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "@/components/page-shell";
import { allStates } from "@/lib/states/load";

export const metadata: Metadata = {
  title: "Medical bill rights by state",
  description: "What each state's law adds to federal protections on surprise bills, hospital financial help, medical debt and facility fees.",
};

export default function StatesPage() {
  const states = allStates();
  return (
    <PageShell
      eyebrow="Your rights"
      title="Medical bill rights by state"
      lede="Federal law protects everyone. Many states add more: limits on surprise bills, free or discounted hospital care, rules for medical debt. Pick your state to see what applies, with official sources."
      wide
    >
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3" aria-label="States">
        {states.map((s) => (
          <li key={s.state}>
            <Link href={`/states/${s.state.toLowerCase()}`} className="flex min-h-12 items-center rounded-md border border-rule bg-card px-4 font-semibold text-primary hover:bg-primary-faint">
              {s.name}
            </Link>
          </li>
        ))}
      </ul>
    </PageShell>
  );
}
