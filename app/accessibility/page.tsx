import type { Metadata } from "next";
import { PageShell } from "@/components/page-shell";
import { ContactLine } from "@/components/contact";

export const metadata: Metadata = {
  title: "Accessibility",
  description: "TrueTotal aims to meet WCAG 2.2 AA so everyone can check a medical bill.",
};

export default function AccessibilityPage() {
  return (
    <PageShell eyebrow="Policies" title="Accessibility" updated="December 27, 2026">
      <p className="lede">
        Everyone should be able to check a medical bill. We build TrueTotal to meet the Web Content
        Accessibility Guidelines (WCAG) 2.2 at level AA.
      </p>

      <h2>What we do</h2>
      <ul>
        <li>Every step works with a keyboard alone, with a clear focus outline.</li>
        <li>Pages are built to work with screen readers. Progress while reading a bill is announced.</li>
        <li>Text is large by default and uses Atkinson Hyperlegible, a typeface designed for people with low vision.</li>
        <li>Colors meet contrast requirements, and color is never the only way we show something.</li>
        <li>The site works when zoomed to 200% and on small phone screens.</li>
        <li>If you ask your device to reduce motion, we turn animations off.</li>
        <li>We write in plain language and explain every billing term the first time we use it.</li>
      </ul>

      <h2>How we test</h2>
      <p>
        Automated accessibility checks (axe) run on every page and every step of the bill checker
        before each change goes live. We also test the whole flow with only a keyboard.
      </p>

      <h2>Known limits</h2>
      <ul>
        <li>
          Reading a photo of a bill can make mistakes. You can always review and fix what we read, or
          type the lines in by hand.
        </li>
        <li>
          Downloaded letter PDFs may not work as well with screen readers as the web page. Every letter
          can also be copied as plain text.
        </li>
      </ul>

      <h2>Tell us about a problem</h2>
      <p>
        If something doesn&apos;t work for you, please tell us what page you were on and what happened.
        {" "}
        <ContactLine withName={false} />
      </p>
    </PageShell>
  );
}
