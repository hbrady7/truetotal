import type { Metadata } from "next";
import { PageShell } from "@/components/page-shell";

export const metadata: Metadata = {
  title: "Sources and data",
  description: "Every dataset and law TrueTotal relies on, with where it came from and when we checked it.",
};

export default function SourcesPage() {
  return (
    <PageShell
      eyebrow="About"
      title="Sources and data"
      lede="Every check on TrueTotal follows a written rule tied to an official source. This page lists each dataset we use, where it came from, and when we last updated it."
    >
      <h2>Where our data comes from</h2>
      <p>
        We use public data published by the federal government, mainly the Centers for Medicare &amp;
        Medicaid Services (CMS), the Department of Health and Human Services (HHS), the Internal
        Revenue Service (IRS) and the Consumer Financial Protection Bureau (CFPB), plus state laws and
        state agency websites.
      </p>
      <p>
        Each dataset is downloaded from its official source, checked, and stored with the date we got
        it, the period it covers, and a checksum. The full list, with links and dates, appears here as
        each dataset is added.
      </p>

      <h2>How we check legal rules</h2>
      <p>
        Before a rule about your rights goes on the site, we confirm it against the law itself or an
        official agency page, and record the citation and the date we checked. If we can&apos;t confirm
        something, we leave it out.
      </p>
    </PageShell>
  );
}
