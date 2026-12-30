import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RichText } from "@/components/guides/rich-text";
import { SummaryBox } from "@/components/page-shell";
import { formatLongDate } from "@/lib/dates";
import { CATEGORY_LABELS, GUIDES, guideBySlug, guideSources, sourceFor } from "@/lib/guides";

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return GUIDES.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const guide = guideBySlug((await params).slug);
  return guide ? { title: guide.title, description: guide.description } : { title: "Guide not found" };
}

export default async function GuidePage({ params }: Props) {
  const guide = guideBySlug((await params).slug);
  if (!guide) notFound();
  const sources = guideSources(guide);
  const related = guide.related.map(guideBySlug).filter((g) => g !== undefined);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 md:py-14">
      <header className="max-w-3xl">
        <p className="eyebrow">
          <Link href="/guides">{CATEGORY_LABELS[guide.category]}</Link>
        </p>
        <h1 className="mt-2 text-[2.25rem] leading-[1.1] font-extrabold sm:text-4xl">{guide.title}</h1>
        <p className="mt-4 text-lg text-ink-soft">{guide.description}</p>
        <p className="mt-3 text-sm text-ink-soft">Last reviewed {formatLongDate(guide.reviewed)}</p>
      </header>
      <div className="prose-tt mt-10">
        <SummaryBox>
          <ul className="list-disc space-y-1 pl-5">
            {guide.summary.map((s) => (
              <li key={s}>
                <RichText text={s} />
              </li>
            ))}
          </ul>
          {guide.tool ? (
            <p className="!mt-4">
              <Link href={guide.tool.href} className="btn btn-primary no-underline">
                {guide.tool.label}
              </Link>
            </p>
          ) : null}
        </SummaryBox>

        {guide.deadlines.length > 0 ? (
          <section aria-labelledby="deadlines">
            <h2 id="deadlines">Deadlines</h2>
            <div className="overflow-x-auto">
              <table>
                <thead>
                  <tr>
                    <th scope="col">What</th>
                    <th scope="col">When</th>
                    <th scope="col">Rule</th>
                  </tr>
                </thead>
                <tbody>
                  {guide.deadlines.map((d) => {
                    const s = sourceFor(d.source);
                    return (
                      <tr key={d.label}>
                        <td>{d.label}</td>
                        <td>{d.when}</td>
                        <td>{s ? <a href={s.url} rel="noreferrer">{s.title.split(" — ")[0]}</a> : null}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        {guide.blocks.map((b, i) =>
          b.type === "h2" ? (
            <h2 key={i}>{b.text}</h2>
          ) : b.type === "p" ? (
            <p key={i}>
              <RichText text={b.text} />
            </p>
          ) : b.type === "ul" ? (
            <ul key={i}>
              {b.items.map((item) => (
                <li key={item}>
                  <RichText text={item} />
                </li>
              ))}
            </ul>
          ) : (
            <ol key={i}>
              {b.items.map((item) => (
                <li key={item}>
                  <RichText text={item} />
                </li>
              ))}
            </ol>
          ),
        )}

        <section aria-labelledby="sources">
          <h2 id="sources">Sources</h2>
          <ul data-citations>
            {sources.map((s) => (
              <li key={s.url + s.title}>
                <a href={s.url} rel="noreferrer">
                  {s.title}
                </a>{" "}
                <span className="text-sm text-ink-soft">(checked {formatLongDate(s.checked)})</span>
              </li>
            ))}
          </ul>
        </section>

        {related.length > 0 ? (
          <section aria-labelledby="related">
            <h2 id="related">Related guides</h2>
            <ul>
              {related.map((g) => (
                <li key={g.slug}>
                  <Link href={`/guides/${g.slug}`}>{g.title}</Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <p className="text-sm text-ink-soft">This guide is general information, not legal advice. Laws and policies change: check the sources, or ask a lawyer about your situation.</p>
      </div>
    </div>
  );
}
