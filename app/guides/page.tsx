import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "@/components/page-shell";
import { CATEGORY_LABELS, GUIDES, type GuideCategory } from "@/lib/guides";

export const metadata: Metadata = {
  title: "Your rights: guides to medical bills",
  description: "Plain-English guides to reading a medical bill, surprise bills, financial help, appeals, medical debt and more, with official sources and deadlines.",
};

const ORDER: GuideCategory[] = ["bills", "rights", "insurance", "help", "debt"];

export default function GuidesPage() {
  return (
    <PageShell
      eyebrow="Your rights"
      title="Guides to your rights"
      lede="Plain-English guides to medical bills and the laws that protect you. Each one lists its official sources and when we last checked it."
      wide
    >
      <div className="space-y-10">
        {ORDER.map((category) => (
          <section key={category} aria-labelledby={`guides-${category}`}>
            <h2 id={`guides-${category}`} className="text-2xl font-extrabold">
              {CATEGORY_LABELS[category]}
            </h2>
            <ul className="mt-4 grid gap-4 md:grid-cols-2">
              {GUIDES.filter((g) => g.category === category).map((g) => (
                <li key={g.slug}>
                  <Link href={`/guides/${g.slug}`} className="card flex h-full flex-col p-5 no-underline hover:border-primary">
                    <span className="text-lg font-bold text-primary">{g.title}</span>
                    <span className="mt-1 text-ink">{g.description}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <section aria-labelledby="guides-states" className="rounded-lg bg-primary-faint p-6">
          <h2 id="guides-states" className="text-2xl font-extrabold">
            Rights by state
          </h2>
          <p className="mt-2">Many states add protections on surprise bills, financial help and medical debt.</p>
          <Link href="/states" className="btn btn-primary mt-4">
            Find your state
          </Link>
        </section>
      </div>
    </PageShell>
  );
}
