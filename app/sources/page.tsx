import { readFileSync } from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import { PageShell } from "@/components/page-shell";
import { formatLongDate } from "@/lib/dates";
import { SOURCES } from "@/lib/rules/sources";

export const metadata: Metadata = {
  title: "Sources and data",
  description: "Every dataset and law TrueTotal relies on, with where it came from and when we checked it.",
};

type ManifestEntry = {
  title: string;
  publisher: string;
  page: string;
  version: string;
  retrieved: string;
  rows?: Record<string, number>;
  releases?: Record<string, string>;
  license: string;
  notes?: string;
};

function readManifest(): Record<string, ManifestEntry> {
  try {
    const file = path.join(process.cwd(), "public", "data", "manifest.json");
    return (JSON.parse(readFileSync(file, "utf8")) as { datasets: Record<string, ManifestEntry> }).datasets;
  } catch {
    return {};
  }
}

const ROW_LABELS: Record<string, string> = {
  practitioner: "doctor and other practitioner codes",
  outpatient_hospital: "hospital outpatient codes",
  dme: "medical equipment codes",
  hospital: "hospital code pairs",
  codes: "codes",
  zips: "ZIP codes",
  localities: "payment localities",
  opps: "hospital outpatient rates",
  clfs: "lab test rates",
  asp: "drug payment limits",
  "2026": "2026 fee schedule codes",
  "2027": "2027 fee schedule codes",
};

export default function SourcesPage() {
  const datasets = Object.entries(readManifest());
  return (
    <PageShell
      eyebrow="About"
      title="Sources and data"
      lede="Every check on TrueTotal follows a written rule tied to an official source. This page lists each dataset we use, where it came from, and when we got it."
    >
      <h2>Datasets</h2>
      <p>
        Each dataset is downloaded from its official source, checked, and published with the site as small files your
        browser loads only when it needs them. Nothing about your bill is sent: the browser asks for files by code
        prefix, like &quot;codes starting with 992&quot;.
      </p>
      {datasets.length === 0 ? <p>No datasets are published yet.</p> : null}
      {datasets.map(([key, d]) => (
        <section key={key} aria-labelledby={`ds-${key}`} className="card !mt-5 p-5" data-citations>
          <h3 id={`ds-${key}`} className="!mt-0 text-lg font-bold">
            {d.title}
          </h3>
          <dl className="mt-2 grid gap-x-6 gap-y-1 text-base sm:grid-cols-[auto_1fr]">
            <dt className="font-semibold">Published by</dt>
            <dd>
              <a href={d.page} rel="noreferrer" target="_blank">
                {d.publisher}
              </a>
            </dd>
            <dt className="font-semibold">Version</dt>
            <dd>{d.releases ? Object.values(d.releases).join("; ") : d.version}</dd>
            <dt className="font-semibold">Downloaded</dt>
            <dd>{formatLongDate(d.retrieved)}</dd>
            {d.rows ? (
              <>
                <dt className="font-semibold">Size</dt>
                <dd>
                  {Object.entries(d.rows)
                    .map(([k, v]) => `${v.toLocaleString("en-US")} ${ROW_LABELS[k] ?? k}`)
                    .join(", ")}
                </dd>
              </>
            ) : null}
          </dl>
          {d.notes ? <p className="!mt-3 text-base text-ink-soft">{d.notes}</p> : null}
          <p className="!mt-2 text-sm text-ink-soft">{d.license}</p>
        </section>
      ))}

      <h2>Rules and guidance we rely on</h2>
      <ul data-citations>
        {Object.values(SOURCES).map((s) => (
          <li key={s.url}>
            <a href={s.url} rel="noreferrer" target="_blank">
              {s.title}
            </a>{" "}
            <span className="text-ink-soft">(checked {formatLongDate(s.checked)})</span>
          </li>
        ))}
      </ul>

      <h2>How we check legal rules</h2>
      <p>
        Before a rule about your rights goes on the site, we confirm it against the law itself or an official agency
        page, and record the citation and the date we checked. If we can&apos;t confirm something, we leave it out.
      </p>
    </PageShell>
  );
}
