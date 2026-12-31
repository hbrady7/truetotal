/**
 * State of one bill check, kept in memory in the browser. A pure reducer so it
 * can be tested without a browser.
 */
import type { BillLine, CaseDocument, DocumentKind, Eob, HeaderFacts, LineField, Totals } from "@/lib/model";
import { newId } from "@/lib/model/constants";
import { READER_VERSION } from "@/lib/reader/version";
import type { Answers } from "@/lib/rules/types";

export const STEPS = ["add", "review", "questions", "results", "act"] as const;
export type Step = (typeof STEPS)[number];

export const STEP_LABELS: Record<Step, string> = {
  add: "Add your bill",
  review: "Check what we read",
  questions: "A few questions",
  results: "What we found",
  act: "Take action",
};

export type CheckerState = {
  step: Step;
  documents: CaseDocument[];
  /** Answers to the quick questions. Like everything else, they stay in this browser. */
  answers: Answers;
  /** The last deleted line, so it can be restored. */
  undo: { docId: string; line: BillLine; index: number } | null;
};

export const initialState: CheckerState = { step: "add", documents: [], answers: {}, undo: null };

export type CheckerAction =
  | { type: "addDocument"; document: CaseDocument }
  | { type: "removeDocument"; docId: string }
  /** A document read again (a photo page added): it keeps its place and id. */
  | { type: "replaceDocument"; docId: string; document: CaseDocument }
  | { type: "setKind"; docId: string; kind: DocumentKind }
  | { type: "updateHeader"; docId: string; patch: Partial<Omit<HeaderFacts, "totals">> }
  | { type: "updateTotals"; docId: string; patch: Partial<Totals> }
  | { type: "updateLine"; docId: string; lineId: string; patch: Partial<BillLine> }
  | { type: "addLine"; docId: string; lineId?: string }
  | { type: "deleteLine"; docId: string; lineId: string }
  | { type: "undoDelete" }
  | { type: "updateEob"; docId: string; patch: Partial<Omit<Eob, "lines">> }
  | { type: "setAnswers"; patch: Partial<Answers> }
  | { type: "goTo"; step: Step }
  /** A saved case opened from this device. */
  | { type: "load"; documents: CaseDocument[]; answers: Answers; step: Step }
  | { type: "reset" };

export function blankLine(docId: string, id = newId("line")): BillLine {
  return {
    id,
    docId,
    modifiers: [],
    description: "",
    units: 1,
    amountCents: 0,
    kind: "charge",
    confidence: 1,
    fieldConfidence: {},
    flags: { added: true },
  };
}

export function manualDocument(name = "Lines typed in by hand"): CaseDocument {
  const id = newId("doc");
  return {
    id,
    name,
    kind: "itemized_bill",
    source: "manual",
    pageCount: 0,
    header: { totals: {} },
    lines: [blankLine(id)],
    readerVersion: READER_VERSION,
    readAt: new Date().toISOString(),
    notes: [],
  };
}

const FIELD_FOR_KEY: Partial<Record<keyof BillLine, LineField>> = {
  date: "date",
  revenueCode: "revenueCode",
  code: "code",
  modifiers: "modifiers",
  description: "description",
  units: "units",
  amountCents: "amount",
};

function mapDoc(state: CheckerState, docId: string, fn: (doc: CaseDocument) => CaseDocument): CheckerState {
  return { ...state, documents: state.documents.map((d) => (d.id === docId ? fn(d) : d)) };
}

export function checkerReducer(state: CheckerState, action: CheckerAction): CheckerState {
  switch (action.type) {
    case "addDocument":
      return { ...state, documents: [...state.documents, action.document], undo: null };
    case "removeDocument":
      return { ...state, documents: state.documents.filter((d) => d.id !== action.docId), undo: null };
    case "replaceDocument":
      return mapDoc({ ...state, undo: null }, action.docId, () => ({
        ...action.document,
        id: action.docId,
        lines: action.document.lines.map((l) => ({ ...l, docId: action.docId })),
      }));
    case "setKind":
      return mapDoc(state, action.docId, (d) => ({ ...d, kind: action.kind }));
    case "updateHeader":
      return mapDoc(state, action.docId, (d) => ({ ...d, header: { ...d.header, ...action.patch } }));
    case "updateTotals":
      return mapDoc(state, action.docId, (d) => ({ ...d, header: { ...d.header, totals: { ...d.header.totals, ...action.patch } } }));
    case "updateLine":
      return mapDoc(state, action.docId, (d) => ({
        ...d,
        lines: d.lines.map((line) => {
          if (line.id !== action.lineId) return line;
          // A field the person typed or confirmed is fully trusted from now on.
          const confirmed = { ...line.fieldConfidence };
          for (const key of Object.keys(action.patch) as (keyof BillLine)[]) {
            const field = FIELD_FOR_KEY[key];
            if (field) confirmed[field] = 1;
          }
          const edited = Object.keys(action.patch).some((k) => k !== "flags");
          return {
            ...line,
            ...action.patch,
            fieldConfidence: confirmed,
            flags: { ...line.flags, ...action.patch.flags, ...(edited ? { edited: true } : {}) },
          };
        }),
      }));
    case "addLine":
      return mapDoc(state, action.docId, (d) => ({ ...d, lines: [...d.lines, blankLine(d.id, action.lineId)] }));
    case "deleteLine": {
      const doc = state.documents.find((d) => d.id === action.docId);
      const index = doc?.lines.findIndex((l) => l.id === action.lineId) ?? -1;
      if (!doc || index < 0) return state;
      const next = mapDoc(state, action.docId, (d) => ({ ...d, lines: d.lines.filter((l) => l.id !== action.lineId) }));
      return { ...next, undo: { docId: action.docId, line: doc.lines[index]!, index } };
    }
    case "undoDelete": {
      if (!state.undo) return state;
      const { docId, line, index } = state.undo;
      const next = mapDoc(state, docId, (d) => {
        const lines = [...d.lines];
        lines.splice(Math.min(index, lines.length), 0, line);
        return { ...d, lines };
      });
      return { ...next, undo: null };
    }
    case "updateEob":
      return mapDoc(state, action.docId, (d) => {
        const eob: Eob = d.eob ?? { networkStatus: "unknown", lines: [], totals: {} };
        return { ...d, eob: { ...eob, ...action.patch, totals: { ...eob.totals, ...action.patch.totals } } };
      });
    case "setAnswers": {
      const answers: Answers = { ...state.answers, ...action.patch };
      // Drop answers the person cleared, so "undefined" never stands for an answer.
      for (const key of Object.keys(action.patch) as (keyof Answers)[]) if (answers[key] === undefined) delete answers[key];
      return { ...state, answers };
    }
    case "goTo":
      return { ...state, step: action.step };
    case "load":
      return { step: action.step, documents: action.documents, answers: action.answers, undo: null };
    case "reset":
      return initialState;
  }
}

/** Fields we were unsure about and the person hasn't confirmed. */
export function uncertainFields(line: BillLine, threshold = 0.8): LineField[] {
  return (Object.entries(line.fieldConfidence) as [LineField, number][])
    .filter(([, value]) => value < threshold)
    .map(([field]) => field);
}
