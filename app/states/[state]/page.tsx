import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SummaryBox } from "@/components/page-shell";
import { Citations } from "@/components/states/citations";
import { formatLongDate } from "@/lib/dates";
import { SOURCES } from "@/lib/rules/sources";
import { loadState } from "@/lib/states/load";
import { STATE_CODES, type StateData } from "@/lib/states/schema";

type Props = { params: Promise<{ state: string }> };

export function generateStaticParams() {
  return STATE_CODES.map((code) => ({ state: code.toLowerCase() }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = loadState((await params).state);
  if (!data) return { title: "State not found" };
  return {
    title: `Medical bill rights in ${data.name}`,
    description: `What ${data.name} law adds to federal protections on surprise bills, hospital financial help, medical debt and facility fees, with official sources.`,
  };
}

const SURPRISE: Record<StateData["surpriseBilling"]["stateLaw"], string> = {
  comprehensive: "Broad state protections",
  partial: "Some state protections",
  none: "No state law beyond federal protections",
  unknown: "We couldn't confirm",
};
const AMBULANCE: Record<StateData["surpriseBilling"]["groundAmbulance"]["protected"], string> = {
  yes: "Protected",
  partial: "Partly protected",
  no: "Not covered by state law",
  unknown: "We couldn't confirm",
};
const CREDIT: Record<StateData["medicalDebt"]["creditReporting"]["status"], string> = {
  banned: "State law bans reporting medical debt",
  limited: "State law limits reporting medical debt",
  none: "No state law",
  unknown: "We couldn't confirm",
};

function charityLine(d: StateData): string {
  const c = d.charityCare;
  if (c.stateLaw !== "yes") return c.stateLaw === "no" ? "No state law (federal rules still apply to nonprofit hospitals)" : "We couldn't confirm";
  const parts = [];
  if (c.freeCareUpToFplPercent) parts.push(`free care up to ${c.freeCareUpToFplPercent}% of the poverty level`);
  if (c.discountUpToFplPercent) parts.push(`discounts up to ${c.discountUpToFplPercent}%`);
  return parts.length ? `Yes: ${parts.join(", ")}` : "Yes";
}

function Section({ id, title, status, summary, children }: { id: string; title: string; status: string; summary: string; children?: React.ReactNode }) {
  return (
    <section aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      <p className="!mt-1 text-sm font-semibold text-primary">{status}</p>
      <p>{summary}</p>
      {children}
    </section>
  );
}

export default async function StatePage({ params }: Props) {
  const data = loadState((await params).state);
  if (!data) notFound();
  const debt = data.medicalDebt;
  const credit = debt.creditReporting;
  const sol = debt.statuteOfLimitations;
  const contacts = [data.complaints.insuranceDepartment, data.complaints.attorneyGeneral];

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 md:py-14">
      <header className="max-w-3xl">
        <p className="eyebrow">
          <Link href="/states">Rights by state</Link>
        </p>
        <h1 className="mt-2 text-[2.25rem] leading-[1.1] font-extrabold sm:text-4xl">Medical bill rights in {data.name}</h1>
        <p className="mt-4 text-lg text-ink-soft">
          Federal law protects everyone in the U.S. This page covers what {data.name} law adds. We checked each point against official
          sources on {formatLongDate(data.lastVerified)}.
        </p>
      </header>
      <div className="prose-tt mt-10">
        <SummaryBox title={`${data.name} at a glance`}>
          <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[max-content_1fr]">
            <dt className="font-semibold">Surprise bills</dt>
            <dd>{SURPRISE[data.surpriseBilling.stateLaw]}</dd>
            <dt className="font-semibold">Ground ambulance bills</dt>
            <dd>{AMBULANCE[data.surpriseBilling.groundAmbulance.protected]}</dd>
            <dt className="font-semibold">Hospital financial help law</dt>
            <dd>{charityLine(data)}</dd>
            <dt className="font-semibold">Medical debt on credit reports</dt>
            <dd>{CREDIT[credit.status]}</dd>
            <dt className="font-semibold">Interest on medical debt</dt>
            <dd>
              {debt.interestCap.status === "capped" && debt.interestCap.maxAnnualPercent !== null
                ? `Capped at ${debt.interestCap.maxAnnualPercent}% a year`
                : debt.interestCap.status === "none"
                  ? "No cap just for medical debt"
                  : "We couldn't confirm"}
            </dd>
            <dt className="font-semibold">Time limit to sue over a bill</dt>
            <dd>{sol.years ? `Generally ${sol.years} years` : "We couldn't confirm"}</dd>
          </dl>
        </SummaryBox>

        <Section id="surprise" title="Surprise bills" status={SURPRISE[data.surpriseBilling.stateLaw]} summary={data.surpriseBilling.summary}>
          <Citations items={data.surpriseBilling.citations} />
          <p>
            The federal No Surprises Act also protects you in every state. Our <Link href="/tools/surprise-bill">surprise bill checker</Link> walks you
            through it.
          </p>
        </Section>

        <Section
          id="ambulance"
          title="Ground ambulance bills"
          status={AMBULANCE[data.surpriseBilling.groundAmbulance.protected]}
          summary={data.surpriseBilling.groundAmbulance.summary}
        >
          <Citations items={data.surpriseBilling.groundAmbulance.citations} />
        </Section>

        <Section id="charity" title="Hospital financial help (charity care)" status={charityLine(data)} summary={data.charityCare.summary}>
          {data.charityCare.appliesTo ? <p className="text-sm text-ink-soft">Applies to: {data.charityCare.appliesTo}</p> : null}
          <Citations items={data.charityCare.citations} />
          <p>
            In every state, nonprofit hospitals must also follow federal rules on financial help. See if you might qualify with our{" "}
            <Link href="/tools/financial-help">financial help screener</Link>.
          </p>
        </Section>

        <Section id="credit" title="Medical debt on credit reports" status={CREDIT[credit.status]} summary={credit.summary}>
          {credit.status === "banned" || credit.status === "limited" ? (
            <p>
              In October 2025 the Consumer Financial Protection Bureau said it believes federal law overrides state laws like this one. That view
              isn&apos;t binding, and courts will decide. So mention the state law if you dispute a report.
            </p>
          ) : null}
          <Citations items={credit.status === "banned" || credit.status === "limited" ? [...credit.citations, SOURCES.fcraPreemption2025] : credit.citations} />
        </Section>

        <Section
          id="interest"
          title="Interest on medical debt"
          status={debt.interestCap.status === "capped" && debt.interestCap.maxAnnualPercent !== null ? `Capped at ${debt.interestCap.maxAnnualPercent}% a year` : debt.interestCap.status === "none" ? "No cap just for medical debt" : "We couldn't confirm"}
          summary={debt.interestCap.summary}
        >
          <Citations items={debt.interestCap.citations} />
        </Section>

        <Section id="time-limit" title="Time limit to sue over a bill" status={sol.years ? `Generally ${sol.years} years${sol.basis ? `: ${sol.basis}` : ""}` : "We couldn't confirm"} summary={sol.summary}>
          <Citations items={sol.citations} />
        </Section>

        {debt.otherProtections.length > 0 ? (
          <section aria-labelledby="other">
            <h2 id="other">Other protections</h2>
            {debt.otherProtections.map((p) => (
              <div key={p.title}>
                <h3>{p.title}</h3>
                <p>{p.summary}</p>
                <Citations items={p.citations} />
              </div>
            ))}
          </section>
        ) : null}

        <Section id="facility" title="Facility fees" status={data.facilityFees.status === "limited" ? "State law limits them" : data.facilityFees.status === "none" ? "No state limit" : "We couldn't confirm"} summary={data.facilityFees.summary}>
          <Citations items={data.facilityFees.citations} />
        </Section>

        <section aria-labelledby="complain">
          <h2 id="complain">Where to complain in {data.name}</h2>
          <p>If a billing office or insurer won&apos;t fix a problem, these state offices take complaints. Filing is free.</p>
          <ul data-citations>
            {contacts.map((c) => (
              <li key={c.url}>
                <a href={c.url} rel="noreferrer">
                  {c.name}
                </a>
                {c.phone ? `, ${c.phone}` : ""}
                {c.confirmed === false ? <span className="block text-sm text-ink-soft">This page blocked our automated check, so confirm the address before you rely on it.</span> : null}
              </li>
            ))}
          </ul>
          <Citations items={data.complaints.citations} />
        </section>

        <p className="text-sm text-ink-soft">
          This is general information about {data.name} law, not legal advice. Laws change: check the sources, or ask a lawyer or your state&apos;s
          consumer office about your situation. Last checked {formatLongDate(data.lastVerified)}.
        </p>
      </div>
    </div>
  );
}
