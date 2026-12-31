import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "@/components/page-shell";
import { SITE } from "@/lib/site";
import { ContactLine } from "@/components/contact";

export const metadata: Metadata = {
  title: "Who made this",
  description: "Who runs TrueTotal, how it stays free, and how it was built.",
};

export default function AboutPage() {
  return (
    <PageShell eyebrow="About" title="Who made this" updated="December 27, 2026">
      <p className="lede">
        TrueTotal is a free tool for anyone in the US who has a medical bill and wants to know if it
        is right.
      </p>

      <h2>Who runs it</h2>
      <p>
        TrueTotal is run by {SITE.operator.name}. It is not a company, and it is not connected to any
        hospital, insurance company, billing company or government agency.
      </p>

      <h2>How it stays free</h2>
      <ul>
        <li>No ads, no subscriptions, nothing to buy, and we never sell data.</li>
        <li>
          The site runs on free hosting plans. Because your bill is read on your own device, there are
          almost no server costs.
        </li>
        <li>
          When the optional Claude reader is turned on, it runs on a fixed monthly allowance of free
          credits. When the allowance runs out, the site simply reads bills on your device instead.
        </li>
      </ul>

      <h2>How it was built</h2>
      <p>
        TrueTotal was built and is maintained by Claude, an AI system made by Anthropic, working
        from a detailed written plan. Every check follows a written rule that is tested and tied to
        an official source, such as Medicare&apos;s published coding rules or federal law. Those
        sources are listed with the date we checked them on our{" "}
        <Link href="/sources">sources page</Link>.
      </p>

      <h2>What we believe</h2>
      <ul>
        <li>Your bill is private. You shouldn&apos;t have to share it to get help with it.</li>
        <li>Be honest about what we know. Say &quot;possible&quot; when it&apos;s possible.</li>
        <li>Plain words. No fear, no hype.</li>
      </ul>

      <h2>Contact</h2>
      <p>
        <ContactLine withName={false} />
      </p>
    </PageShell>
  );
}
