/**
 * The findings report (C.4 step 6): everything we found, how sure we are,
 * how we got each amount, and the sources, as blocks for a PDF.
 */
import { formatLongDate, todayLocal } from "@/lib/dates";
import type { CaseDocument } from "@/lib/model";
import { formatUSD } from "@/lib/money";
import { summarize, totalImpact } from "@/lib/rules/engine";
import type { FairPriceRow } from "@/lib/rules/price-01";
import { CONFIDENCE_LABELS, type Finding } from "@/lib/rules/types";
import { billDocuments, lineName } from "@/lib/rules/util";
import type { PdfBlock } from "./pdf";

export const REPORT_DISCLAIMER = "These are possible issues, not legal or medical advice. TrueTotal read and checked this bill on your device; nothing was sent to us.";

export function reportBlocks(documents: CaseDocument[], findings: Finding[], prices: FairPriceRow[], today = todayLocal()): PdfBlock[] {
  const blocks: PdfBlock[] = [{ text: "Bill check report", style: "title" }];
  const lines = new Map(documents.flatMap((d) => d.lines.map((l) => [l.id, l] as const)));
  const bills = billDocuments(documents);
  blocks.push({
    text: [
      `Made on ${formatLongDate(today)} with TrueTotal.`,
      ...bills.map((b) => `Bill: ${[b.header.provider, b.header.accountNumber ? `account ${b.header.accountNumber}` : null, b.header.statementDate ? `dated ${formatLongDate(b.header.statementDate)}` : null].filter(Boolean).join(", ") || b.name}`),
    ].join("\n"),
    style: "small",
  });

  const savings = summarize(findings, documents);
  const actionable = findings.filter((f) => f.confidence === "likely_mistake" || f.confidence === "worth_asking");
  blocks.push({ text: "Summary", style: "heading" });
  blocks.push({
    text:
      actionable.length === 0
        ? "We didn't find any of the problems we check for. That doesn't prove every charge is right."
        : `We found ${actionable.length} ${actionable.length === 1 ? "thing" : "things"} worth a closer look: ${formatUSD(savings.likelyCents)} in likely mistakes and ${formatUSD(savings.worthAskingCents)} worth asking about. Possible savings if the billing office agrees; each charge is counted once.`,
  });

  if (findings.length) blocks.push({ text: "What we found", style: "heading" });
  findings.forEach((f, i) => {
    const amount = totalImpact(f);
    const counted = f.confidence === "likely_mistake" || f.confidence === "worth_asking";
    const evidence = f.evidence
      .flatMap((e) => e.lineIds)
      .map((id) => lines.get(id))
      .filter((l): l is NonNullable<typeof l> => Boolean(l))
      .map((l) => `- ${l.date ? `${formatLongDate(l.date)}: ` : ""}${lineName(l)}, ${formatUSD(l.amountCents)}`);
    blocks.push({ text: `${i + 1}. ${f.title} (${CONFIDENCE_LABELS[f.confidence]})`, style: "heading" });
    blocks.push({
      text: [
        f.summary,
        ...evidence,
        `Why it matters: ${f.why}`,
        `How sure we are: ${f.confidenceReason}`,
        amount > 0 ? `${counted ? "Possible savings" : "Amount in question"}: ${formatUSD(amount)}. ${f.impactExplanation}` : f.impactExplanation,
        f.deadline ? `${f.deadline.label} ${formatLongDate(f.deadline.date)}. ${f.deadline.basis}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
    });
    blocks.push({ text: [`Rule ${f.ruleId} (version ${f.ruleVersion}). Sources:`, ...f.sources.map((s) => `- ${s.title}: ${s.url} (checked ${formatLongDate(s.checked)})`)].join("\n"), style: "small" });
  });

  const priced = prices.filter((p) => p.ratio >= 1.5).sort((a, b) => b.ratio - a.ratio);
  if (priced.length) {
    blocks.push({ text: "Fair price check", style: "heading" });
    blocks.push({ text: "What Medicare pays for the same services, as context when you ask for a lower price. These aren't mistakes and aren't counted as savings." });
    blocks.push({ text: priced.map((p) => `- ${p.name}: your charge ${formatUSD(p.chargedCents)}, Medicare pays ${formatUSD(p.medicareCents)} (${p.basis})`).join("\n"), style: "small" });
  }

  blocks.push({ text: REPORT_DISCLAIMER, style: "small" });
  return blocks;
}
