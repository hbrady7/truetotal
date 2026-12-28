import type { Metadata } from "next";
import Link from "next/link";
import { PageShell, SummaryBox } from "@/components/page-shell";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Terms of use",
  description: "The terms for using TrueTotal, a free medical bill checker.",
};

export default function TermsPage() {
  return (
    <PageShell eyebrow="Policies" title="Terms of use" updated="December 27, 2026">
      <SummaryBox>
        <ul>
          <li>TrueTotal is free. There is nothing to buy and no account.</li>
          <li>It points out possible problems. It is not legal, medical, tax or financial advice.</li>
          <li>Please check what it shows you before you act on it. You decide what to send.</li>
        </ul>
      </SummaryBox>

      <h2>Using TrueTotal</h2>
      <p>
        You may use TrueTotal for your own bills, or to help a family member or someone who asked you
        for help. Please don&apos;t try to break the site, overload it, or use the Claude reader for
        anything other than reading medical bills and related documents.
      </p>

      <h2>What TrueTotal is and isn&apos;t</h2>
      <p>
        TrueTotal reads a bill, compares it with published rules and data, and shows possible
        problems with an honest note about how sure we are. A possible problem is not proof of a
        mistake. There can be good reasons for a charge that we can&apos;t see, such as details in
        your medical records.
      </p>
      <p>
        TrueTotal is not a law firm, a doctor, or a billing service, and it does not act for you. Using
        it does not create a lawyer–client or any other professional relationship. Letters and scripts
        are templates that you review, edit and send yourself. See the{" "}
        <Link href="/disclaimer">disclaimer</Link>.
      </p>

      <h2>Accuracy</h2>
      <p>
        We work hard to keep our rules, data and guides correct and dated, and we list our sources.
        Laws, prices and code rules change. Reading a photo can go wrong, which is why we ask you to
        check what we read. We can&apos;t promise that anything on the site is complete, current or
        free of errors.
      </p>

      <h2>No warranty</h2>
      <p>
        TrueTotal is provided &quot;as is&quot;, without warranties of any kind, to the fullest extent
        the law allows.
      </p>

      <h2>Limit of liability</h2>
      <p>
        To the fullest extent the law allows, the people who run TrueTotal are not liable for any loss
        or damage that comes from using it or relying on it. Some places don&apos;t allow these limits,
        so they may not apply to you.
      </p>

      <h2>Changes</h2>
      <p>We may update these terms. The date at the top shows the latest version.</p>

      <h2>Contact</h2>
      <p>
        {SITE.operator.name}. {SITE.operator.contact}.
      </p>
    </PageShell>
  );
}
