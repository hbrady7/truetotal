import type { Metadata } from "next";
import Link from "next/link";
import { PageShell, SummaryBox } from "@/components/page-shell";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy",
  description: "How TrueTotal keeps your medical bill private: it's read and stored on your own device.",
};

export default function PrivacyPage() {
  return (
    <PageShell eyebrow="Policies" title="Privacy" updated="December 29, 2026">
      <SummaryBox>
        <ul>
          <li>Your bill is read on your own phone or computer. We don&apos;t receive it.</li>
          <li>Anything you save stays in this browser on this device. You can delete it with one button.</li>
          <li>No account, no ads, no tracking cookies, and we never sell or share data.</li>
          <li>We count page visits without cookies, using the page address only.</li>
          <li>
            Only if you choose &quot;Read with Claude&quot; are the pages you picked sent to Anthropic to be
            read. We ask every time, and we keep nothing.
          </li>
        </ul>
      </SummaryBox>

      <h2>What stays on your device</h2>
      <p>
        When you add a bill, your browser reads it. The photos or PDFs, the text we read from them,
        your answers to our questions, the problems we point out and any letters you write all stay
        in your browser&apos;s storage on your device. They are not sent to us.
      </p>
      <p>
        If you choose to save a case, it is kept in this browser until you delete it. You can add a
        passcode so the saved case is encrypted. If you forget the passcode, the case can&apos;t be
        opened, by you or anyone else, because we never have a copy.
      </p>
      <p>
        You can export a saved case to a file, to keep a copy or move it to another device. A locked
        case exports locked, with the same passcode. An unlocked file can be read by anyone who has it.
      </p>
      <p>
        To remove everything, use <strong>Delete everything</strong> on the Saved cases page, or clear
        this site&apos;s data in your browser settings.
      </p>

      <h2>What we collect</h2>
      <p>
        We use Vercel Web Analytics to count page visits. It does not use cookies. For each visit it
        records the page address (we remove anything after a question mark), the time, the referring
        site, a rough location (country, region and city based on your connection), your browser,
        operating system and device type. Visits are grouped using a short-lived code made from the
        request that is thrown away after 24 hours. It can&apos;t be used to follow you to other sites.
      </p>
      <p>
        We never record what is on your bill, your answers, what we found, or your letters.
      </p>

      <h2>Our hosting</h2>
      <p>
        The site is hosted by Vercel. Like any web host, Vercel&apos;s servers see technical details
        of each request, such as your IP address and the page asked for, in order to deliver the site
        and protect it from abuse. Our own server code keeps no record of what you send it. Vercel
        keeps our runtime logs for one hour.
      </p>

      <h2 id="claude">If you choose &quot;Read with Claude&quot;</h2>
      <p>
        Some photos are hard to read on a phone. When this option is available, you can choose to have
        Claude, an AI system made by Anthropic, read the pages you pick. We always ask first, and the
        choice is never made for you.
      </p>
      <ul>
        <li>
          <strong>What is sent:</strong> the pages you chose, made smaller first, or the text of a PDF.
          We send them over an encrypted connection to our server, which passes them to Anthropic&apos;s
          API and sends back the result.
        </li>
        <li>
          <strong>What we keep:</strong> nothing. Our server handles the request in memory and does not
          save or log your pages, the text, or the result. For each request it logs only a random
          request number, the number of pages, how long it took, whether it worked, and how much of the
          API it used.
        </li>
        <li>
          <strong>What Anthropic keeps:</strong> under Anthropic&apos;s published policy for its API,
          inputs and outputs are deleted within 30 days. They can be kept longer only if they are
          flagged for breaking Anthropic&apos;s usage policy, or when the law requires it. Anthropic
          does not use API data to train its models by default. The Claude model we use requires this
          standard 30-day retention.
        </li>
      </ul>
      <p>
        On the results page you can also ask Claude to write a short summary. That sends only the
        findings and totals, never your pages, your answers, your name or your account number, under
        the same rules.
      </p>
      <p>
        If you&apos;d rather not send anything, choose &quot;Read privately on this device.&quot; Every
        feature works that way.
      </p>

      <h2>Children</h2>
      <p>TrueTotal is meant for adults. It is not directed at children under 13.</p>

      <h2>Your rights</h2>
      <p>
        Because we don&apos;t hold your bill or any account, there is nothing about you on our side to
        look up, correct or delete. Your saved data is on your device, where you control it. Our{" "}
        <Link href="/consumer-health-data">consumer health data policy</Link> has more detail for
        people in states with health privacy laws.
      </p>

      <h2>Changes</h2>
      <p>
        If we change this policy, we&apos;ll update the date at the top. We will not start collecting
        your bill or health information.
      </p>

      <h2>Contact</h2>
      <p>
        {SITE.operator.name}. {SITE.operator.contact}.
      </p>
    </PageShell>
  );
}
