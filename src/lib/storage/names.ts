import type { CaseDocument } from "@/lib/model";

/** A sensible default name for a saved case: the provider and the first service date. */
export function defaultCaseName(documents: CaseDocument[], now = new Date()): string {
  const bill = documents.find((d) => d.kind !== "eob") ?? documents[0];
  const provider = bill?.header.provider?.trim();
  const date = bill?.header.serviceFromDate ?? bill?.header.admissionDate ?? bill?.header.statementDate;
  const when = date
    ? new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })
    : now.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  return `${provider ? provider.slice(0, 80) : "Medical bill"}, ${when}`.slice(0, 120);
}
