/**
 * The on-device reader: positioned text in, a structured bill out.
 * Pure TypeScript, so it runs in a Web Worker and in Node tests alike.
 */
import { newId, type BillLine, type CaseDocument, type ReadSource } from "@/lib/model";
import { extractHeader } from "./header";
import { detectKind } from "./kind";
import { buildRows } from "./layout";
import { parseLines } from "./lines";
import type { PageText, Row } from "./types";

export const READER_VERSION = "ondevice-1.0.0";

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

  const { lines: parsed, headerRows, tableRows } = parseLines(rows, { referenceYear });
  const excluded = new Set([...headerRows, ...tableRows]);
  const { factRows: _factRows, ...header } = extractHeader(rows, excluded);
  void _factRows;
  const kind = detectKind(rows, parsed.length, parsed.filter((l) => l.code || l.revenueCode).length, headerRows.size > 0);

  const lines: BillLine[] =
    kind === "eob"
      ? []
      : parsed.map(({ rowIndex: _row, descriptionX0: _x, ...line }) => {
          void _row;
          void _x;
          return { ...line, id: newId("line"), docId };
        });

  const notes = [...(info.notes ?? [])];
  if (kind === "summary_bill") {
    notes.push("This looks like a summary bill without a list of charges. Ask for an itemized bill to check every charge.");
  }

  return {
    id: docId,
    name: info.name,
    kind,
    source: info.source,
    pageCount: info.pageCount ?? pages.length,
    header,
    lines,
    readerVersion: READER_VERSION,
    readAt: (info.now ?? new Date()).toISOString(),
    notes,
  };
}
