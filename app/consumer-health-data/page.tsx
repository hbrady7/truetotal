import type { Metadata } from "next";
import Link from "next/link";
import { PageShell, SummaryBox } from "@/components/page-shell";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Consumer health data policy",
  description:
    "TrueTotal's consumer health data privacy policy, for state laws such as Washington's My Health My Data Act.",
};

export default function ConsumerHealthDataPage() {
  return (
    <PageShell eyebrow="Policies" title="Consumer health data policy" updated="December 30, 2026">
      <p className="lede">
        Some states, such as Washington, Nevada and Connecticut, have laws about &quot;consumer
        health data&quot;: information that could reveal something about a person&apos;s health. A
        medical bill is that kind of information. This page explains how TrueTotal handles it.
      </p>

      <SummaryBox>
        <p>
          Your bill and everything about it stay on your device. We don&apos;t keep, sell or share
          your health data. The only time it leaves your device is when you choose &quot;Read with
          Claude&quot;: then our server receives the pages you pick, passes them to Anthropic to be
          read, and keeps nothing.
        </p>
      </SummaryBox>

      <h2>What health data is involved</h2>
      <p>
        A medical bill can show the care you received, the provider, dates of service, codes for
        services, amounts charged and paid, and insurance details. When you use TrueTotal, this
        information is read and kept on your own device. We don&apos;t receive it, except the pages
        you send when you choose &quot;Read with Claude&quot;, which our server passes straight to
        Anthropic and doesn&apos;t keep.
      </p>

      <h2>Why it is used</h2>
      <p>
        Only to do what you asked: read your bill, check it for possible mistakes, explain it, and
        fill in letters. We do not use it for anything else, such as advertising.
      </p>

      <h2>Who it is shared with</h2>
      <ul>
        <li>
          <strong>No one, by default.</strong> On-device reading sends nothing anywhere.
        </li>
        <li>
          <strong>Anthropic, only if you choose &quot;Read with Claude&quot;.</strong> The pages you
          pick are sent through our server to Anthropic&apos;s API so Claude can read them. We ask for
          your consent each time. Our server keeps nothing. See{" "}
          <Link href="/privacy#claude">what Anthropic keeps</Link>.
        </li>
      </ul>
      <p>We never sell consumer health data, and we never share it with advertisers or data brokers.</p>

      <h2>Your rights</h2>
      <p>
        You can see, change and delete everything TrueTotal has saved, because it is all on your
        device: open <Link href="/cases">Saved cases</Link>, or use Delete everything. You can also
        withdraw consent for Claude reading at any time by simply not choosing it; every feature
        works on your device alone.
      </p>
      <p>
        Because we hold no consumer health data about you, a request to us to access or delete it
        will find nothing to return or remove. You can still contact us with any question, and we
        will answer.
      </p>

      <h2>Contact</h2>
      <p>
        {SITE.operator.name}. {SITE.operator.contact}.
      </p>
    </PageShell>
  );
}
