import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "@/components/page-shell";

export const metadata: Metadata = {
  title: "Help",
  description: "Answers to common questions about checking a medical bill with TrueTotal.",
};

const TOPICS = [
  {
    q: "What is an itemized bill, and how do I get one?",
    a: (
      <>
        An itemized bill lists every charge, with a date, a code and a price. Many hospitals send a
        short summary first. You can ask the billing office for the itemized bill. TrueTotal can write
        that request for you.
      </>
    ),
  },
  {
    q: "What is an EOB?",
    a: (
      <>
        EOB stands for Explanation of Benefits. It&apos;s the statement your insurance company sends
        after a claim. It shows what the provider charged, what your plan paid, and what you owe. It
        is not a bill, but it is the best way to check one.
      </>
    ),
  },
  {
    q: "What if TrueTotal reads my bill wrong?",
    a: (
      <>
        Before anything is checked, we show you what we read. You can fix any line, add a missing one,
        or delete one. Parts we weren&apos;t sure about are marked. You can also type the lines in by
        hand.
      </>
    ),
  },
  {
    q: "How do I take a good photo of a bill?",
    a: (
      <>
        Lay the page flat in good light, without your shadow on it. Get all four corners in the picture.
        Hold the phone straight above the page, not at an angle. Take one photo per page, and use
        &ldquo;Add a page&rdquo; for the next one. If a photo looks blurry or dark, we&apos;ll ask whether
        you want to retake it.
      </>
    ),
  },
  {
    q: "Where is my information saved?",
    a: (
      <>
        Only in this browser on this device, and only if you choose to save. See{" "}
        <Link href="/privacy">Privacy</Link>.
      </>
    ),
  },
  {
    q: "How do I delete everything?",
    a: (
      <>
        Open <Link href="/cases">Saved cases</Link> and choose Delete everything. You can also clear
        this site&apos;s data in your browser settings.
      </>
    ),
  },
  {
    q: "Does it work without internet?",
    a: (
      <>
        Yes, after your first visit. You can add TrueTotal to your home screen. The bill checker works
        offline, reading on your device.
      </>
    ),
  },
  {
    q: "Can TrueTotal call the hospital for me?",
    a: (
      <>
        No. We give you letters and phone scripts so you can do it yourself, and we show the deadlines
        that matter.
      </>
    ),
  },
];

export default function HelpPage() {
  return (
    <PageShell eyebrow="Help" title="Help" lede="Answers to the questions people ask most.">
      <div className="divide-y divide-rule border-y border-rule">
        {TOPICS.map((item) => (
          <details key={item.q} className="group py-1">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-md py-3 text-lg font-bold [&::-webkit-details-marker]:hidden">
              {item.q}
              <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5 shrink-0 text-primary transition-transform group-open:rotate-180">
                <path d="M5 7.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </summary>
            <p className="pb-5 text-ink-soft">{item.a}</p>
          </details>
        ))}
      </div>
    </PageShell>
  );
}
