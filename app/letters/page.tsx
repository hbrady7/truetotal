import type { Metadata } from "next";
import { PageShell } from "@/components/page-shell";
import { StandaloneLetters } from "@/components/letters/standalone-letters";

export const metadata: Metadata = {
  title: "Letters and phone scripts",
  description: "Free letters to fix a medical bill: ask for an itemized bill, dispute errors, appeal a denial, ask for financial help and more. Made on your device.",
};

export default function LettersPage() {
  return (
    <PageShell
      eyebrow="Take action"
      title="Letters and phone scripts"
      lede="Ready-to-send letters for the most common medical bill problems, and what to say when you call. Fill in the blanks, then download a PDF or copy the text. Nothing you type leaves this device."
      wide
    >
      <StandaloneLetters />
    </PageShell>
  );
}
