import type { Metadata } from "next";
import { PageShell } from "@/components/page-shell";

export const metadata: Metadata = {
  title: "Disclaimer",
  description: "TrueTotal shares general information and possible issues, not legal or medical advice.",
};

export default function DisclaimerPage() {
  return (
    <PageShell eyebrow="Policies" title="Disclaimer" updated="December 27, 2026">
      <p className="lede">
        TrueTotal points out possible billing problems and shares general information about your
        rights. It is not legal, medical, tax or financial advice.
      </p>

      <h2>Possible issues, not conclusions</h2>
      <p>
        When TrueTotal flags something, it means the bill doesn&apos;t match a published rule or looks
        unusual. That makes it worth asking about. It does not prove the bill is wrong. Every finding
        shows how sure we are and why.
      </p>

      <h2>Savings are estimates</h2>
      <p>
        Dollar amounts are what a charge could be worth if the billing office agrees it was a mistake.
        They are not promises. Medicare prices are shown only as context for what care usually costs,
        and are never counted as savings.
      </p>

      <h2>Not a law firm, doctor or government agency</h2>
      <p>
        TrueTotal is not a law firm and does not give legal advice. It does not give medical advice and
        can&apos;t judge whether care was needed. It is not part of, or endorsed by, any government
        agency, hospital, insurance company or billing company. For advice about your own situation,
        talk with a lawyer, a free legal aid office, your state&apos;s insurance department, or a
        patient advocate.
      </p>

      <h2>Codes and data</h2>
      <p>
        We use public data from the Centers for Medicare &amp; Medicaid Services and other official
        sources, listed with dates on our sources page. CPT® is a registered trademark of the American
        Medical Association. We show CPT code numbers only and describe services in our own words.
      </p>
    </PageShell>
  );
}
