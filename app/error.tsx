"use client";

import Link from "next/link";

/** Shown when a page breaks in the browser. Nothing about the error leaves the device. Kept tiny: it ships with every page. */
export default function Error({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 md:py-14">
      <h1 className="text-[2.25rem] leading-[1.1] font-extrabold sm:text-4xl">Something went wrong on this page</h1>
      <p className="mt-4 text-lg text-ink-soft">This is a problem on our side, not something you did. Nothing about it is sent to us.</p>
      <p className="mt-4">
        Try again first. Saved cases are still in <Link href="/cases">Saved cases</Link>. If you hadn&apos;t saved yet, you may need to add the bill again.
      </p>
      <p className="mt-6 flex flex-wrap gap-3">
        <button type="button" className="btn btn-primary" onClick={() => retry()}>
          Try again
        </button>
        <Link href="/" className="btn btn-secondary">
          Go to the home page
        </Link>
      </p>
    </div>
  );
}
