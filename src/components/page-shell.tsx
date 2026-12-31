import type { ReactNode } from "react";

/** Standard layout for inner pages: a title block, then readable long-form content. */
export function PageShell({
  eyebrow,
  title,
  lede,
  updated,
  children,
  wide = false,
}: {
  eyebrow?: string;
  title: string;
  lede?: ReactNode;
  updated?: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 md:py-14">
      <header className="max-w-3xl">
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <h1 className="mt-2 text-[2.25rem] leading-[1.1] font-extrabold sm:text-4xl">{title}</h1>
        {lede ? <p className="mt-4 text-lg text-ink-soft">{lede}</p> : null}
        {updated ? <p className="mt-3 text-sm text-ink-soft">Last updated {updated}</p> : null}
      </header>
      <div className={wide ? "mt-10" : "prose-tt mt-10"}>{children}</div>
    </div>
  );
}

/** A plain-English summary box at the top of a policy page. */
export function SummaryBox({ title = "The short version", children }: { title?: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="callout">
      <h2 className="!mt-0 text-xl font-bold">{title}</h2>
      <div className="mt-3 space-y-2">{children}</div>
    </section>
  );
}
