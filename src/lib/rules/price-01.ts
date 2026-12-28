/**
 * PRICE-01: charges far above what Medicare pays for the same service.
 * Context for negotiating, never counted as savings.
 */
import type { BillLine } from "@/lib/model";
import type { Cents } from "@/lib/money";
import { billSetting } from "./setting";
import { SOURCES } from "./sources";
import type { Finding, RuleContext, RuleData, Setting, Source } from "./types";
import { billDocuments, charges, lineName, makeFinding, money } from "./util";

export const FAR_ABOVE_RATIO = 3;
const MIN_GAP_CENTS = 5000;

export type FairPriceRow = {
  docId: string;
  lineId: string;
  name: string;
  chargedCents: Cents;
  medicareCents: Cents;
  ratio: number;
  basis: string;
  source: Source;
};

const SOURCE_FOR: Record<string, Source> = {
  pfs: SOURCES.pfs,
  opps: SOURCES.opps,
  clfs: SOURCES.clfs,
  asp: SOURCES.asp,
};

export function fairPriceRows(ctx: Pick<RuleContext, "case"> & { data: Pick<RuleData, "medicarePrice"> }): FairPriceRow[] {
  const rows: FairPriceRow[] = [];
  if (!ctx.data.medicarePrice) return rows;
  for (const doc of billDocuments(ctx.case.documents)) {
    const setting: Setting = billSetting(doc);
    for (const line of charges(doc) as BillLine[]) {
      const price = ctx.data.medicarePrice(line, setting, ctx.case.answers.zip);
      if (!price || price.cents <= 0) continue;
      rows.push({
        docId: doc.id,
        lineId: line.id,
        name: lineName(line),
        chargedCents: line.amountCents,
        medicareCents: price.cents,
        ratio: line.amountCents / price.cents,
        basis: price.basis,
        source: SOURCE_FOR[price.source] ?? SOURCES.pfs,
      });
    }
  }
  return rows;
}

export const price01 = {
  id: "PRICE-01",
  version: "1.0.0",
  title: "Far above Medicare's price",
  run(ctx: RuleContext): Finding[] {
    const findings: Finding[] = [];
    const far = fairPriceRows(ctx).filter((r) => r.ratio >= FAR_ABOVE_RATIO && r.chargedCents - r.medicareCents >= MIN_GAP_CENTS);
    const byDoc = new Map<string, FairPriceRow[]>();
    for (const row of far) byDoc.set(row.docId, [...(byDoc.get(row.docId) ?? []), row]);
    for (const [docId, rows] of byDoc) {
      const top = [...rows].sort((a, b) => b.ratio - a.ratio)[0]!;
      findings.push(
        makeFinding(
          {
            ruleId: "PRICE-01",
            ruleVersion: "1.0.0",
            dataVersions: [`pfs ${ctx.data.versions.pfs ?? ""}`.trim(), `prices ${ctx.data.versions.prices ?? ""}`.trim()],
            title: `${rows.length === 1 ? "A charge is" : `${rows.length} charges are`} far above what Medicare pays`,
            summary: `For example, ${top.name} costs ${money(top.chargedCents)} on your bill. Medicare pays about ${money(top.medicareCents)} for the same thing, so your bill's price is about ${Math.round(top.ratio)} times higher.`,
            why: "Hospitals set their own list prices, and most patients with insurance never pay them. Knowing what Medicare pays helps when you ask for a lower price or a payment plan.",
            confidence: "good_to_know",
            confidenceReason: "This isn't a mistake. It's a fair-price comparison you can use when you talk to the billing office.",
            evidence: [{ docId, lineIds: rows.map((r) => r.lineId) }],
            impactExplanation: "Not counted as savings. Medicare prices are shown as context only.",
            sources: [...new Set(rows.map((r) => r.source))],
            nextSteps: [{ kind: "letter", template: "price-request", label: "Ask for a lower price" }],
          },
          `${docId}:prices`,
        ),
      );
    }
    return findings;
  },
};
