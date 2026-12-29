/**
 * The on-device reader: positioned text in, a structured bill out.
 * Pure TypeScript, so it runs in a Web Worker and in Node tests alike.
 */
import type { BillLine, CaseDocument, ReadSource } from "@/lib/model";
import { newId } from "@/lib/model/constants";
import { READER_VERSION } from "./version";
import { parseEob } from "./eob";
import { extractHeader } from "./header";
import { detectKind } from "./kind";
import { buildRows } from "./layout";
import { parseLines } from "./lines";
import type { PageText, Row } from "./types";

export { READER_VERSION } from "./version";

export type ReadInfo = {
  name: string;
  source: ReadSource;
  docId?: string;
  pageCount?: number;
  notes?: string[];
  /** Year to use for dates printed without one. Defaults to the statement year, then this year. */
  referenceYear?: number;
  now?: Date;
};

export function rowsFromPages(pages: PageText[]): Row[] {
  return pages.flatMap((page) => buildRows(page));
}

export function readPages(pages: PageText[], info: ReadInfo): CaseDocument {
  const docId = info.docId ?? newId("doc");
  const rows = rowsFromPages(pages);
  const preliminary = extractHeader(rows, new Set());
  const referenceYear =
    info.referenceYear ??
    Number((preliminary.statementDate ?? preliminary.serviceFromDate ?? "").slice(0, 4) || (info.now ?? new Date()).getFullYear());

  // OCR repairs apply row by row, to rows from OCR pages only (a PDF can mix text and scanned pages).
  const { lines: parsed, headerRows, tableRows } = parseLines(rows, { referenceYear });
  const excluded = new Set([...headerRows, ...tableRows]);
  const { factRows: _factRows, ...header } = extractHeader(rows, excluded);
  void _factRows;
  const kind = detectKind(rows, parsed.length, parsed.filter((l) => l.code || l.revenueCode).length, headerRows.size > 0);

  // On an EOB, the biggest text at the top is the plan's name; the provider is printed as a labeled fact.
  const eob = kind === "eob" ? parseEob(rows, { referenceYear }).eob : undefined;
  if (eob) {
    eob.insurerName = header.provider;
    header.insurerName = header.provider;
    header.mentionsInsurance = true;
  }

  // On OCR pages, a date outside the printed dates of service is more likely a misread digit than a
  // billing error, so the person is asked to check it before the rules run.
  const ocrPages = new Set(pages.filter((p) => p.ocr).map((p) => p.page));
  const from = header.admissionDate ?? header.serviceFromDate;
  const to = header.dischargeDate ?? header.serviceToDate;
  const outsideStay = (date: string | undefined) => Boolean(date && from && to && (date < from || date > to));

  const lines: BillLine[] =
    kind === "eob"
      ? []
      : parsed.map(({ rowIndex: _row, descriptionX0: _x, ...line }) => {
          void _row;
          void _x;
          if (line.page !== undefined && ocrPages.has(line.page) && line.kind === "charge" && outsideStay(line.date)) {
            line.fieldConfidence = { ...line.fieldConfidence, date: Math.min(line.fieldConfidence.date ?? 1, 0.6) };
            line.confidence = Math.min(line.confidence, 0.6);
          }
          return { ...line, id: newId("line"), docId };
        });

  const notes = [...(info.notes ?? [])];
  if (kind === "summary_bill") {
    notes.push("This looks like a summary bill without a list of charges. Ask for an itemized bill to check every charge.");
  }
  if (eob) {
    notes.push(
      eob.lines.length > 0
        ? "This is an Explanation of Benefits (EOB) from your plan. It isn't a bill: we use it to check what your bill says you owe."
        : "This looks like an Explanation of Benefits (EOB), but we couldn't read its table. You can type what it says you owe in the next step.",
    );
  }

  return {
    id: docId,
    name: info.name,
    kind,
    source: info.source,
    pageCount: info.pageCount ?? pages.length,
    header,
    lines,
    ...(eob ? { eob } : {}),
    readerVersion: READER_VERSION,
    readAt: (info.now ?? new Date()).toISOString(),
    notes,
  };
}
