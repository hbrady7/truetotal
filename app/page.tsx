import Link from "next/link";
import { SampleBillFigure } from "@/components/sample-bill-figure";

const STEPS = [
  {
    title: "Add your bill",
    body: "Take a photo, upload a PDF or screenshot, or type in the lines. Add your insurance statement too, if you have one.",
  },
  {
    title: "Check what we read",
    body: "Fix anything we read wrong. Then answer a few quick questions, like whether it was an emergency.",
  },
  {
    title: "See what to do next",
    body: "See possible mistakes and what each could be worth, the rights that apply to you, and letters ready to send.",
  },
];

const CHECKS = [
  "Charges listed twice",
  "More of something than one day allows",
  "Services that shouldn't be billed together",
  "Codes that don't exist, or dates outside your stay",
  "Totals that don't add up",
  "Payments that weren't credited",
  "A bill that doesn't match your insurance statement",
  "Surprise bills that federal law protects you from",
  "Charges far above a Good Faith Estimate",
  "Financial help that nonprofit hospitals must offer",
  "Medicaid and Medicare billing protections",
  "Collections and credit report rules",
];

const FAQS = [
  {
    q: "Is it really free?",
    a: (
      <>
        Yes. There are no ads, no subscriptions and nothing to buy. TrueTotal runs on free plans,
        so there is nothing to charge you for. <Link href="/about">How it stays free</Link>.
      </>
    ),
  },
  {
    q: "Do you see my bill?",
    a: (
      <>
        No. Your bill is read on your own phone or computer and stays there. If you choose to let
        Claude read a hard-to-read photo, we ask you first and explain exactly what is sent.{" "}
        <Link href="/privacy">Read our privacy promise</Link>.
      </>
    ),
  },
  {
    q: "Is this legal advice?",
    a: (
      <>
        No. We point out possible problems and share general information about your rights. For
        advice about your situation, talk with a lawyer or a free legal aid office.
      </>
    ),
  },
  {
    q: "What kinds of bills work?",
    a: (
      <>
        Hospital bills work best. Doctor, lab, imaging and ambulance bills work too. A bill that
        lists each charge (an itemized bill) gives the best results. If you only have a summary,
        we help you ask for the itemized one.
      </>
    ),
  },
  {
    q: "What happens if something looks wrong?",
    a: (
      <>
        We help you write a letter or plan a call to the billing office, and we show the deadlines
        that matter. You decide what to send.
      </>
    ),
  },
];

export default function HomePage() {
  return (
    <>
      <section className="mx-auto grid max-w-6xl gap-10 px-4 pt-10 pb-16 sm:px-6 md:pt-16 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:gap-14">
        <div>
          <h1 className="text-[2.5rem] leading-[1.06] font-extrabold tracking-[-0.025em] sm:text-5xl">
            Check your medical bill line by line, <span className="text-primary">free</span>.
          </h1>
          <p className="mt-5 max-w-xl text-lg text-ink-soft">
            Add a photo or PDF. We point out anything that looks wrong, explain it in plain English,
            and help you write letters to fix it. No account. Your bill stays on your device unless you choose otherwise.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            {/* No prefetch: keeps the home page light; the checker loads on click. */}
            <Link href="/check" prefetch={false} className="btn btn-primary text-lg">
              Check my bill
            </Link>
            <Link href="/check?sample=1" prefetch={false} className="btn btn-secondary text-lg">
              Try a sample bill
            </Link>
          </div>
          <p className="mt-5 text-sm text-ink-soft">No ads · Nothing to buy · Works on your phone</p>
        </div>
        <SampleBillFigure />
      </section>

      <section aria-labelledby="how-heading" className="border-y border-rule bg-card">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <h2 id="how-heading" className="text-3xl font-extrabold">
            How it works
          </h2>
          <ol className="mt-8 grid gap-8 md:grid-cols-3">
            {STEPS.map((step, index) => (
              <li key={step.title} className="flex gap-4">
                <span
                  aria-hidden="true"
                  className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-soft font-mono text-lg font-bold text-primary"
                >
                  {index + 1}
                </span>
                <div>
                  <h3 className="text-xl font-bold">{step.title}</h3>
                  <p className="mt-2 text-ink-soft">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-8">
            <Link href="/how-it-works">More about how we check bills</Link>
          </p>
        </div>
      </section>

      <section aria-labelledby="privacy-heading" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="grid gap-8 md:grid-cols-[1fr_1.4fr] md:gap-14">
          <div>
            <h2 id="privacy-heading" className="text-3xl font-extrabold">
              Your bill stays with you
            </h2>
            <p className="mt-4 text-ink-soft">
              A medical bill says a lot about you. We built TrueTotal so we never need to see it.
            </p>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2">
            {[
              ["Read on your device", "Your phone or computer reads the bill. It isn't uploaded to us."],
              ["No account", "No sign-up, no email, no password. Just open it and use it."],
              ["No tracking", "No ads and no tracking cookies. We only count page visits."],
              ["You're in control", "Save a case on this device if you want. Delete everything with one button."],
            ].map(([title, body]) => (
              <li key={title} className="card p-5">
                <h3 className="font-bold">{title}</h3>
                <p className="mt-1 text-sm text-ink-soft">{body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="checks-heading" className="border-y border-rule bg-card">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <h2 id="checks-heading" className="text-3xl font-extrabold">
            What we check
          </h2>
          <p className="mt-3 max-w-2xl text-ink-soft">
            Every check follows a written rule with an official source, like Medicare&apos;s coding
            rules or federal law. We tell you how sure we are about each one.
          </p>
          <ul className="mt-8 grid gap-x-10 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
            {CHECKS.map((check) => (
              <li key={check} className="flex gap-3">
                <svg aria-hidden="true" viewBox="0 0 20 20" className="mt-1 size-5 shrink-0 text-primary">
                  <path d="M5 10.5l3.2 3.2L15 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span>{check}</span>
              </li>
            ))}
          </ul>
          <p className="mt-8 max-w-2xl text-sm text-ink-soft">
            We also show what Medicare pays for the same care where you live, so you know what a
            fair price looks like when you talk to the billing office.
          </p>
        </div>
      </section>

      <section aria-labelledby="sample-heading" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="card flex flex-col items-start gap-5 p-6 sm:p-8 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 id="sample-heading" className="text-2xl font-extrabold">
              Not ready to use your own bill?
            </h2>
            <p className="mt-2 max-w-xl text-ink-soft">
              Try a made-up hospital bill and see what TrueTotal finds. Nothing to upload.
            </p>
          </div>
          <Link href="/check?sample=1" prefetch={false} className="btn btn-secondary shrink-0">
            Try a sample bill
          </Link>
        </div>
      </section>

      <section aria-labelledby="faq-heading" className="mx-auto max-w-6xl px-4 sm:px-6">
        <h2 id="faq-heading" className="text-3xl font-extrabold">
          Questions people ask
        </h2>
        <div className="mt-6 max-w-3xl divide-y divide-rule border-y border-rule">
          {FAQS.map((item) => (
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
        <p className="mt-6">
          <Link href="/help">More answers in Help</Link>
        </p>
      </section>
    </>
  );
}
