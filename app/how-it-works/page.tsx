import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "@/components/page-shell";

export const metadata: Metadata = {
  title: "How it works",
  description: "How TrueTotal reads a medical bill, checks it against written rules, and helps you act.",
};

const LEVELS = [
  {
    name: "Likely mistake",
    body: "The bill breaks a clear, published rule. For example, the same service is listed twice with nothing to explain it.",
  },
  {
    name: "Worth asking about",
    body: "Something looks off, but there may be a reason we can't see. Asking the billing office is a good idea.",
  },
  {
    name: "Your rights",
    body: "A law or rule may protect you here, like the No Surprises Act or a nonprofit hospital's financial help. We show the deadline.",
  },
  {
    name: "Good to know",
    body: "Useful context, like what Medicare pays for the same care. It isn't counted as savings.",
  },
];

export default function HowItWorksPage() {
  return (
    <PageShell
      eyebrow="About"
      title="How it works"
      lede="Four steps: read the bill, check it against written rules, explain what we found, and help you act."
    >
      <h2>1. Reading your bill</h2>
      <p>
        Your phone or computer reads the bill. For a PDF, we pull the text straight from the file. For a
        photo or a scanned page, we even out the light, straighten the page, then read the words on your
        device. The first photo downloads the reading engine from this site (about 7 MB). We rebuild each
        line of the bill: the date, the code, the description, how many, and the charge.
      </p>
      <p>
        Then we show you what we read in a table, so you can fix anything we got wrong. Parts we were
        unsure about are marked. Nothing is checked until you have had a chance to look.
      </p>
      <p>
        Some photos are hard to read. When it&apos;s available, you can choose to have Claude, an AI
        system made by Anthropic, read them instead. We always ask first. See our{" "}
        <Link href="/privacy#claude">privacy page</Link> for exactly what is sent.
      </p>

      <h2>2. Checking it against written rules</h2>
      <p>
        AI never decides what is wrong with your bill. Each check is a written rule, tested on sample
        bills, and tied to an official source such as Medicare&apos;s coding edits or federal law. For
        example, one rule looks for the same service listed twice on the same day. Another compares
        the bill with your insurer&apos;s statement.
      </p>
      <p>A few quick questions, like whether it was an emergency, let us check the rules that fit you.</p>

      <h2>3. Telling you how sure we are</h2>
      <p>Every finding has one of four labels:</p>
      <dl className="space-y-4">
        {LEVELS.map((level) => (
          <div key={level.name} className="card p-4">
            <dt className="font-bold">{level.name}</dt>
            <dd className="mt-1 text-ink-soft">{level.body}</dd>
          </div>
        ))}
      </dl>
      <p>
        We add up possible savings only from &quot;likely mistakes&quot; and &quot;worth asking
        about&quot;, shown separately, and we never count a charge twice.
      </p>

      <h2>4. Helping you act</h2>
      <p>
        For each finding we suggest a next step: a letter to the billing office, a phone script, or a
        form to fill in. Letters come from templates we wrote and reviewed. You add your own name and
        address, review the letter, and send it yourself. We also make a plan in deadline order, with
        calendar reminders.
      </p>

      <h2>What we can&apos;t do</h2>
      <ul>
        <li>We can&apos;t see your medical records, so we can&apos;t tell if care was needed.</li>
        <li>We can&apos;t contact the hospital or insurer for you.</li>
        <li>We can&apos;t promise a bill will be lowered. We show what is worth asking about.</li>
      </ul>
    </PageShell>
  );
}
