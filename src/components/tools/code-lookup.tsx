"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { CodeDetails, SearchHit } from "@/lib/codes/lookup";
import { formatUSD } from "@/lib/money";

const POPULAR = ["99285", "99213", "85025", "80053", "74177", "36415", "96374", "J2405"];
const KIND_LABEL: Record<CodeDetails["kind"], string> = {
  cpt: "CPT code",
  "cpt-category-iii": "CPT Category III code",
  "cpt-lab-pla": "CPT lab test code",
  hcpcs: "HCPCS code",
  revenue: "Revenue code",
  unknown: "Code",
};

const lookup = () => import("@/lib/codes/lookup");

function looksLikeCode(q: string) {
  // CPT (99285), HCPCS (J2405), Category III and lab codes (0001U), or revenue codes (0450).
  return /^\s*(\d{5}|[A-Za-z]\d{4}|\d{4}[A-Za-z]|\d{3,4})\s*$/.test(q);
}

function Details({ d, zip }: { d: CodeDetails; zip: string }) {
  const id = useId();
  return (
    <article aria-labelledby={`${id}-code`} className="card p-5 sm:p-6">
      <p className="text-sm font-semibold text-ink-soft">{KIND_LABEL[d.kind]}</p>
      <h2 id={`${id}-code`} className="font-mono text-3xl font-bold">
        {d.code}
      </h2>
      <p className="mt-2 text-lg">{d.description ?? "We don't have a description for this code."}</p>
      <p className="mt-1 text-sm text-ink-soft">
        {d.descriptionSource === "cms"
          ? "Description from CMS's HCPCS file."
          : d.kind === "revenue"
            ? "Our own description of this revenue code category. Hospitals use revenue codes to group charges by department."
            : "Our own plain-English description of the code's family. CPT's official descriptions belong to the American Medical Association, so we don't show them."}
      </p>
      {d.kind === "revenue" ? null : (
        <>
          {d.listed === false && d.kind !== "hcpcs" ? <p className="mt-3 rounded-md bg-highlight-soft p-3">Medicare&apos;s current fee schedules don&apos;t list this code. It may be new, old, or not covered by Medicare. Ask the billing office what it is.</p> : null}
          {d.hcpcsStatus?.terminated ? <p className="mt-3 rounded-md bg-highlight-soft p-3">CMS ended this code on {d.hcpcsStatus.terminated}. A bill for care after that date shouldn&apos;t use it.</p> : null}

          <h3 className="mt-6 text-lg font-bold">What Medicare pays</h3>
          {d.prices.length === 0 ? (
            <p className="mt-1 text-ink-soft">We don&apos;t have a Medicare price for this code.</p>
          ) : (
            <dl className="mt-2 divide-y divide-rule rounded-md border border-rule">
              {d.prices.map((p) => (
                <div key={p.label} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3">
                  <dt>
                    <span className="font-semibold">{p.label}</span>
                    <span className="block text-sm text-ink-soft">{p.basis}</span>
                  </dt>
                  <dd className="font-mono text-lg font-bold tabular">{formatUSD(p.cents)}</dd>
                </div>
              ))}
            </dl>
          )}
          <p className="mt-2 text-sm text-ink-soft">
            Medicare prices give a sense of scale. Hospitals and private plans usually charge and pay more, so a higher bill isn&apos;t a mistake by itself.
            {zip ? "" : " Add your ZIP code for the local doctor's price."}
          </p>

          {d.mue.length > 0 ? (
            <>
              <h3 className="mt-6 text-lg font-bold">How many Medicare allows per day</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {d.mue.map((m) => (
                  <li key={m.setting}>
                    <span className="font-semibold">
                      {m.setting}: {m.maxUnits}
                    </span>{" "}
                    ({m.why})
                  </li>
                ))}
              </ul>
            </>
          ) : null}

          {d.ncci.length > 0 ? (
            <>
              <h3 className="mt-6 text-lg font-bold">Codes not usually paid on the same day</h3>
              <p className="mt-1 text-ink-soft">Medicare&apos;s coding edits say these are usually part of this service, or don&apos;t go with it, when billed together.</p>
              {d.ncci.map((n) => (
                <details key={n.setting} className="group mt-3 rounded-md border border-rule p-4">
                  <summary className="cursor-pointer font-semibold">
                    {n.setting}: {n.total} {n.total === 1 ? "code" : "codes"}
                  </summary>
                  <ul className="mt-2 space-y-1">
                    {n.pairs.map((p) => (
                      <li key={p.code}>
                        <span className="font-mono font-semibold">{p.code}</span> {p.description ?? ""}
                        <span className="text-sm text-ink-soft">{p.modifierCanAllow ? " (both can be paid when a modifier shows they were separate)" : " (never paid together)"}</span>
                      </li>
                    ))}
                  </ul>
                  {n.total > n.pairs.length ? <p className="mt-2 text-sm text-ink-soft">And {n.total - n.pairs.length} more.</p> : null}
                </details>
              ))}
            </>
          ) : null}
          <p className="mt-6 text-sm text-ink-soft">
            Data: {Object.entries(d.dataVersions)
              .filter(([k]) => ["pfs", "prices", "mue", "ncci-ptp", "hcpcs"].includes(k))
              .map(([k, v]) => `${k} ${v}`)
              .join(", ")}
            . <a href="/sources">About our sources</a>
          </p>
        </>
      )}
    </article>
  );
}

export function CodeLookup() {
  const id = useId();
  const [query, setQuery] = useState("");
  const [zip, setZip] = useState("");
  const [details, setDetails] = useState<CodeDetails | null>(null);
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [status, setStatus] = useState("");
  const resultRef = useRef<HTMLDivElement>(null);

  const show = useCallback(async (code: string, zipCode: string) => {
    setStatus("Looking it up…");
    setHits(null);
    try {
      const { lookupCode } = await lookup();
      const d = await lookupCode(code, zipCode || undefined);
      setDetails(d);
      setStatus("");
      const url = new URL(window.location.href);
      url.searchParams.set("code", d.code);
      window.history.replaceState(null, "", url);
      requestAnimationFrame(() => resultRef.current?.focus());
    } catch {
      setStatus("We couldn't load Medicare's data. Check your connection and try again.");
    }
  }, []);

  const search = async (q: string) => {
    if (!q.trim()) return;
    if (looksLikeCode(q)) return show(q, zip);
    setDetails(null);
    setStatus("Searching…");
    const { searchCpt, searchHcpcs } = await lookup();
    const manifest = (await fetch("/data/manifest.json").then((r) => r.json()).catch(() => null)) as { datasets?: { hcpcs?: { version?: string } } } | null;
    const version = manifest?.datasets?.hcpcs?.version;
    const found = [...searchCpt(q), ...(version ? await searchHcpcs(q, version) : [])];
    setHits(found);
    setStatus(found.length ? `${found.length} ${found.length === 1 ? "match" : "matches"}` : "No matches. Try other words, or type the code from your bill.");
  };

  // Open ?code= links after the first paint, so the page itself stays static.
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("code");
    if (!code) return;
    const timer = window.setTimeout(() => {
      setQuery(code);
      void show(code, "");
    }, 0);
    return () => window.clearTimeout(timer);
  }, [show]);

  return (
    <div className="space-y-6">
      <form
        role="search"
        className="card grid gap-4 p-5 sm:grid-cols-[1fr_10rem_auto] sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          // Read the box itself: on a slow phone, someone can type before the page's scripts load.
          const typed = String(new FormData(e.currentTarget).get("q") ?? query);
          setQuery(typed);
          void search(typed);
        }}
      >
        <div>
          <label htmlFor={`${id}-q`} className="block font-semibold">
            Code or words
          </label>
          <input
            id={`${id}-q`}
            name="q"
            aria-describedby={`${id}-q-hint`}
            className="mt-1 w-full rounded-md border border-rule-strong bg-card px-3 py-2 text-lg"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoComplete="off"
          />
          <p id={`${id}-q-hint`} className="mt-1 text-sm text-ink-soft">
            For example 99285, J2405, 0450 or &ldquo;blood count&rdquo;
          </p>
        </div>
        <div>
          <label htmlFor={`${id}-zip`} className="block font-semibold">
            ZIP code <span className="font-normal text-ink-soft">(optional)</span>
          </label>
          <input
            id={`${id}-zip`}
            inputMode="numeric"
            autoComplete="postal-code"
            maxLength={5}
            className="mt-1 w-full rounded-md border border-rule-strong bg-card px-3 py-2 text-lg"
            value={zip}
            onChange={(e) => setZip(e.target.value.replace(/\D/g, "").slice(0, 5))}
          />
          <p className="mt-1 text-sm text-ink-soft">For local prices</p>
        </div>
        <button type="submit" className="btn btn-primary sm:mb-6">
          Look it up
        </button>
      </form>

      <div>
        <p className="text-sm font-semibold">Common on hospital bills:</p>
        <ul className="mt-2 flex flex-wrap gap-2">
          {POPULAR.map((c) => (
            <li key={c}>
              <button
                type="button"
                className="min-h-11 rounded-full border border-rule-strong bg-card px-4 font-mono font-semibold text-primary hover:bg-primary-faint"
                onClick={() => {
                  setQuery(c);
                  void show(c, zip);
                }}
              >
                {c}
              </button>
            </li>
          ))}
        </ul>
      </div>

      <p role="status" aria-live="polite" className="min-h-6">
        {status}
      </p>

      {hits && hits.length > 0 ? (
        <ul className="divide-y divide-rule rounded-lg border border-rule bg-card" aria-label="Matching codes">
          {hits.map((h) => (
            <li key={`${h.code}-${h.range ?? ""}`}>
              <button type="button" className="flex min-h-12 w-full items-start gap-4 px-4 py-3 text-left hover:bg-primary-faint" onClick={() => void show(h.code, zip)}>
                <span className="w-28 shrink-0 font-mono font-semibold text-primary">{h.range ?? h.code}</span>
                <span>
                  {h.text}
                  <span className="block text-sm text-ink-soft">{h.range ? "A family of codes (our description)" : h.source === "cms" ? "CMS's description" : "Our description"}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <div ref={resultRef} tabIndex={-1} className="focus:outline-none">
        {details ? <Details d={details} zip={zip} /> : null}
      </div>
    </div>
  );
}
