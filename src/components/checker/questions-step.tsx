"use client";

import { useEffect, useState } from "react";
import { COVERAGE_OPTIONS, visibleQuestions } from "@/lib/checker/questions";
import type { CheckerAction } from "@/lib/checker/state";
import { stateForZip } from "@/lib/data/loader";
import type { CaseDocument } from "@/lib/model";
import { formatUSD } from "@/lib/money";
import { isHospitalBill } from "@/lib/rules/case";
import type { Answers, AssistanceStatus } from "@/lib/rules/types";
import { billDocuments, charges, lineName } from "@/lib/rules/util";
import { STATE_NAMES, isStateCode } from "@/lib/states/names";
import { HospitalPicker } from "./hospital-picker";
import { ChoiceQuestion, DateQuestion, MoneyQuestion, NumberQuestion, YES_NO, ZipQuestion, type Option } from "./question-fields";

const ASSISTANCE: Option<AssistanceStatus>[] = [
  { value: "not_applied", label: "No, not yet" },
  { value: "pending", label: "Yes, I'm waiting to hear" },
  { value: "approved", label: "Yes, I was approved" },
  { value: "denied", label: "Yes, I was turned down" },
];

const CASH_PRICE_LINES = 8;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="card space-y-7 p-5 sm:p-6" aria-label={title}>
      <h2 className="text-2xl font-extrabold">{title}</h2>
      {children}
    </section>
  );
}

export function QuestionsStep({
  documents,
  answers,
  dispatch,
  onBack,
  onContinue,
}: {
  documents: CaseDocument[];
  answers: Answers;
  dispatch: (action: CheckerAction) => void;
  onBack: () => void;
  onContinue: () => void;
}) {
  const set = (patch: Partial<Answers>) => dispatch({ type: "setAnswers", patch });
  const show = visibleQuestions(documents, answers);
  const [zipLookup, setZipLookup] = useState<{ zip: string; state: string | null } | null>(null);
  const zip = answers.zip;

  useEffect(() => {
    if (!zip || zip.length !== 5) return;
    let cancelled = false;
    stateForZip(zip)
      .then((state) => {
        if (!cancelled) setZipLookup({ zip, state: state ?? null });
      })
      .catch(() => {
        if (!cancelled) setZipLookup({ zip, state: null });
      });
    return () => {
      cancelled = true;
    };
  }, [zip]);

  const state = zipLookup && zipLookup.zip === zip ? zipLookup.state : undefined;
  const stateName = state && isStateCode(state) ? STATE_NAMES[state] : undefined;
  const zipNote =
    zip?.length === 5 && state !== undefined ? (state === null ? "We couldn't find that ZIP code. Check it, or skip this question." : `That's in ${stateName ?? state}.`) : undefined;
  const bills = billDocuments(documents);
  const hospitalBill = bills.find(isHospitalBill);
  const priced = bills
    .flatMap((b) => charges(b))
    .sort((a, b) => b.amountCents - a.amountCents)
    .slice(0, CASH_PRICE_LINES);

  return (
    <div className="mt-8 space-y-8">
      <p>
        <button type="button" className="text-primary underline" onClick={onContinue}>
          Skip the questions and see what we found
        </button>
      </p>

      <Section title="Your coverage">
        <ChoiceQuestion
          question="What coverage did you have when you got this care?"
          why="Your rights depend on the kind of coverage you had on the date of service."
          options={COVERAGE_OPTIONS}
          value={answers.coverage}
          onChange={(coverage) => set({ coverage })}
        />
        {show.has("qmb") ? (
          <ChoiceQuestion
            question="Are you in the Qualified Medicare Beneficiary (QMB) program?"
            why="People in QMB can't be billed for Medicare deductibles, coinsurance or copays. If you're not sure, your state Medicaid office can tell you."
            options={YES_NO}
            value={answers.qmb}
            onChange={(qmb) => set({ qmb })}
          />
        ) : null}
        {show.has("providerInNetwork") ? (
          <ChoiceQuestion
            question="Was the provider who sent this bill in your plan's network?"
            why="An in-network provider usually can't bill you more than your plan says you owe."
            options={YES_NO}
            value={answers.providerInNetwork}
            onChange={(providerInNetwork) => set({ providerInNetwork })}
          />
        ) : null}
        {show.has("facilityInNetwork") ? (
          <ChoiceQuestion
            question="Was the hospital or surgery center where you got care in your plan's network?"
            why="If it was, doctors who worked there usually can't send you a surprise out-of-network bill."
            options={YES_NO}
            value={answers.facilityInNetwork}
            onChange={(facilityInNetwork) => set({ facilityInNetwork })}
          />
        ) : null}
        {show.has("eobYouOwe") ? (
          <MoneyQuestion
            label="What does your Explanation of Benefits (EOB) say you owe?"
            why="Your plan sends an EOB after it pays its part. We compare it with what the bill asks for. You can also go back and add the EOB itself."
            value={answers.eobYouOweCents}
            onChange={(eobYouOweCents) => set({ eobYouOweCents })}
          />
        ) : null}
        {show.has("claimDenied") ? (
          <ChoiceQuestion
            question="Did your coverage deny the claim, or refuse to pay part of it?"
            why="If it did, you can appeal. We'll show you the deadline."
            options={YES_NO}
            value={answers.claimDenied}
            onChange={(claimDenied) => set({ claimDenied })}
          />
        ) : null}
        {show.has("denialDate") ? (
          <DateQuestion
            label="What date is on the denial notice?"
            why="Appeal deadlines count from this date."
            value={answers.denialDate}
            onChange={(denialDate) => set({ denialDate })}
          />
        ) : null}
      </Section>

      <Section title="About the care">
        <ChoiceQuestion
          question="Was this emergency care?"
          why="Emergency care has extra protections against surprise bills."
          options={YES_NO}
          value={answers.emergency}
          onChange={(emergency) => set({ emergency })}
        />
        {show.has("gotGoodFaithEstimate") ? (
          <ChoiceQuestion
            question="Did you get a written Good Faith Estimate before your care?"
            why="If you pay without insurance, providers must give you an estimate for care you schedule ahead. A bill $400 or more above it can be disputed."
            options={YES_NO}
            value={answers.gotGoodFaithEstimate}
            onChange={(gotGoodFaithEstimate) => set({ gotGoodFaithEstimate })}
          />
        ) : null}
        {show.has("goodFaithEstimate") ? (
          <MoneyQuestion
            label="What was the estimate's total for this provider?"
            why="We compare it with the charges on this bill."
            value={answers.goodFaithEstimateCents}
            onChange={(goodFaithEstimateCents) => set({ goodFaithEstimateCents })}
          />
        ) : null}
        {show.has("scheduledAhead") ? (
          <ChoiceQuestion
            question="Was the care scheduled at least 3 business days ahead?"
            why="If it was, the provider should have given you an estimate."
            options={YES_NO}
            value={answers.scheduledAhead}
            onChange={(scheduledAhead) => set({ scheduledAhead })}
          />
        ) : null}
      </Section>

      <Section title="Where you live">
        <ZipQuestion
          label="Your ZIP code"
          why="We use it for Medicare prices in your area and your state's laws. It stays on this device."
          value={answers.zip}
          note={zipNote}
          onChange={(value) => set({ zip: value })}
        />
        {show.has("hospital") ? (
          <HospitalPicker
            state={state ?? undefined}
            stateName={stateName}
            providerName={hospitalBill?.header.provider}
            value={answers.hospital}
            onChange={(hospital) => set({ hospital })}
          />
        ) : null}
      </Section>

      <Section title="The bill so far">
        <DateQuestion
          label="When did you get the first bill for this care?"
          why="Some deadlines, like the one to apply for hospital financial help, count from the first bill."
          value={answers.firstBillDate}
          onChange={(firstBillDate) => set({ firstBillDate })}
        />
        <MoneyQuestion
          label="How much have you paid on this bill so far?"
          why="We check that the bill shows your payments."
          value={answers.paymentsMadeCents}
          onChange={(paymentsMadeCents) => set({ paymentsMadeCents })}
        />
        <ChoiceQuestion
          question="Has the bill gone to a collection agency?"
          why="Some collection steps aren't allowed, or have to wait."
          options={YES_NO}
          value={answers.inCollections}
          onChange={(inCollections) => set({ inCollections })}
        />
        <ChoiceQuestion
          question="Is it on your credit report?"
          why="Some medical debt shouldn't appear on credit reports at all."
          options={YES_NO}
          value={answers.onCreditReport}
          onChange={(onCreditReport) => set({ onCreditReport })}
        />
        {show.has("lastPaymentDate") ? (
          <DateQuestion
            label="When did you last make a payment, or when was the bill first due?"
            why="Old debts can be past the time limit to sue, which counts from about then."
            value={answers.lastPaymentDate}
            onChange={(lastPaymentDate) => set({ lastPaymentDate })}
          />
        ) : null}
      </Section>

      <Section title="Help paying">
        <p className="text-ink-soft">These answers stay on this device. Hospitals use household size and income to decide who gets free or lower-cost care.</p>
        <NumberQuestion
          label="How many people are in your household?"
          why="Count yourself and the family members who live with you. Hospitals may count a little differently."
          value={answers.householdSize}
          min={1}
          max={20}
          onChange={(householdSize) => set({ householdSize })}
        />
        <MoneyQuestion
          label="About how much does your household earn in a year, before taxes?"
          why="We compare it with the federal poverty guidelines that hospitals use."
          value={answers.annualIncomeCents}
          onChange={(annualIncomeCents) => set({ annualIncomeCents })}
        />
        {show.has("assistance") ? (
          <ChoiceQuestion
            question="Have you applied for financial help from the hospital?"
            why="If you're waiting to hear, collections should pause. If you were approved, the bill should reflect it."
            options={ASSISTANCE}
            value={answers.assistance}
            onChange={(assistance) => set({ assistance })}
          />
        ) : null}
      </Section>

      {show.has("cashPrices") && priced.length > 0 ? (
        <details className="card group p-5 sm:p-6">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-xl font-bold [&::-webkit-details-marker]:hidden">
            I looked up this hospital&apos;s cash prices
            <span className="text-base font-normal text-ink-soft">Optional</span>
          </summary>
          <p className="mt-2 text-ink-soft">
            Hospitals must post the price they charge people who pay without insurance. If you found it for any of these, enter it and we&apos;ll compare.
          </p>
          <div className="mt-5 space-y-6">
            {priced.map((line) => (
              <MoneyQuestion
                key={line.id}
                label={`Cash price for ${lineName(line)}`}
                why={`Your bill charges ${formatUSD(line.amountCents)}${line.units > 1 ? ` for ${line.units} units` : ""}.`}
                value={answers.cashPrices?.[line.id]}
                onChange={(cents) => {
                  const next = { ...answers.cashPrices };
                  if (cents === undefined) delete next[line.id];
                  else next[line.id] = cents;
                  set({ cashPrices: Object.keys(next).length ? next : undefined });
                }}
              />
            ))}
          </div>
        </details>
      ) : null}

      <div className="flex flex-col-reverse gap-3 border-t border-rule pt-6 sm:flex-row sm:justify-between">
        <button type="button" className="btn btn-secondary" onClick={onBack}>
          Back
        </button>
        <button type="button" className="btn btn-primary text-lg" onClick={onContinue}>
          See what we found
        </button>
      </div>
    </div>
  );
}
