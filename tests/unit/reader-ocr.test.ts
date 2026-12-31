import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { BillLine } from "@/lib/model";
import { readPages } from "@/lib/reader";
import { buildRows } from "@/lib/reader/layout";
import { detectHeader, fuzzyHeaderField } from "@/lib/reader/columns";
import {
  LOW_WORD_CONFIDENCE,
  type OcrBlock,
  type OcrLine,
  pageFromOcr,
  PHRASE_GAP_MAX,
  PHRASE_GAP_MIN,
  phraseGapFor,
  photoQuality,
  qualityNote,
  toGray,
} from "@/lib/reader/ocr";
import { OCR_ASSET_DIR, OCR_MODEL_FOLDER, OCR_VERSIONS } from "@/lib/reader/ocr-assets";
import {
  codeCandidates,
  isDrugRevenue,
  repairDate,
  repairDrugCode,
  repairMoney,
  repairNumberWord,
  repairQuantity,
  repairUnitWord,
} from "@/lib/reader/ocr-repair";
import { flattenBackground, type GrayImage, preprocess, resizeGray, stretchContrast, targetSize, toPgm } from "@/lib/reader/preprocess";
import type { PageText } from "@/lib/reader/types";

/** A word is [text, left edge, confidence]. Characters are 10 pixels wide and lines 20 tall. */
type W = [string, number, number?];
const CHAR = 10;

function ocrLine(y: number, words: W[], height = 20): OcrLine {
  return { words: words.map(([text, x0, confidence = 96]) => ({ text, confidence, bbox: { x0, y0: y, x1: x0 + text.length * CHAR, y1: y + height } })) };
}

/** Words of a phrase, with the narrow spaces of a proportional font (6 pixels). */
function phrase(text: string, x0: number, confidence = 96, gap = 6): W[] {
  const out: W[] = [];
  let x = x0;
  for (const word of text.split(" ")) {
    out.push([word, x, confidence]);
    x += word.length * CHAR + gap;
  }
  return out;
}

const blocks = (lines: OcrLine[]): OcrBlock[] => [{ paragraphs: [{ lines }] }];

/** A small bill as OCR would see it, with any rows swapped in. */
function billPage(rows: W[][], header: W[] = [["Date", 50], ["Rev", 200], ["CPT/HCPCS", 300], ...phrase("Description", 450), ["Qty", 900], ...phrase("Unit Price", 1000), ["Charges", 1200]]): OcrBlock[] {
  return blocks([
    ocrLine(40, phrase("Example Hospital", 50)),
    ocrLine(70, phrase("Statement Date: 11/02/2026", 50)),
    ocrLine(100, phrase("Account Number: 12345678", 50)),
    ocrLine(150, header),
    ...rows.map((r, i) => ocrLine(190 + i * 30, r)),
    ocrLine(190 + rows.length * 30 + 40, [...phrase("Total Charges", 900), ["999.00", 1210]]),
  ]);
}

function read(pages: PageText[]) {
  return readPages(pages, { name: "photo", source: "image-ocr", now: new Date("2026-12-01T12:00:00Z") });
}

const flagged = (line: BillLine | undefined, field: keyof BillLine["fieldConfidence"]) => (line?.fieldConfidence[field] ?? 1) < 0.8;

describe("OCR words to positioned text", () => {
  it("joins words into phrases and keeps table columns apart", () => {
    const page = pageFromOcr(blocks([ocrLine(10, [...phrase("CBC W AUTO DIFF", 300), ["186.00", 900]])]), 1, 1000, 100);
    expect(page.ocr).toBe(true);
    expect(page.items.map((i) => i.text)).toEqual(["CBC W AUTO DIFF", "186.00"]);
    expect(page.items[0]!.words?.map((w) => w.text)).toEqual(["CBC", "W", "AUTO", "DIFF"]);
    expect(page.items[0]!.words?.[3]!.x0).toBe(300 + (3 + 1 + 4) * CHAR + 3 * 6);
  });

  it("sets the phrase gap from the page's own word spacing", () => {
    const proportional = blocks(Array.from({ length: 5 }, (_, i) => ocrLine(i * 30, phrase("ONE TWO THREE FOUR", 0))));
    expect(phraseGapFor(proportional)).toBe(PHRASE_GAP_MIN);
    // Fixed-width fonts leave almost a full line height between words.
    const fixed = blocks(Array.from({ length: 5 }, (_, i) => ocrLine(i * 30, phrase("ONE TWO THREE FOUR", 0, 96, 18))));
    expect(phraseGapFor(fixed)).toBe(PHRASE_GAP_MAX);
    expect(phraseGapFor(blocks([ocrLine(0, phrase("TOO FEW", 0))]))).toBe(PHRASE_GAP_MIN);
    // So a fixed-width date stays one value.
    const page = pageFromOcr(blocks([...Array.from({ length: 4 }, (_, i) => ocrLine(i * 30, phrase("ONE TWO THREE FOUR", 0, 96, 18))), ocrLine(200, [...phrase("Sep 5, 2026", 10, 96, 18), ["74177", 300]])]), 1, 1000, 300);
    expect(page.items.slice(-2).map((i) => i.text)).toEqual(["Sep 5, 2026", "74177"]);
  });

  it("uses each line's typical height, so one oversized word box doesn't merge columns", () => {
    const line = ocrLine(10, [["0302", 0], ["07/10/2025", 85]]);
    line.words[1]!.bbox.y0 = -10;
    line.words[1]!.bbox.y1 = 40;
    const page = pageFromOcr(blocks([line]), 1, 500, 100);
    expect(page.items.map((i) => i.text)).toEqual(["0302", "07/10/2025"]);
    expect(page.items[0]!.height).toBe(35);
  });

  it("drops noise: shaded bands, specks off the page and lone marks", () => {
    const lines = [
      ...Array.from({ length: 6 }, (_, i) => ocrLine(100 + i * 30, phrase("GOOD WORDS HERE", 200))),
      ocrLine(400, [["el", 200, 20], ["RESP", 400, 0], ["eo", 600, 10]]),
      ocrLine(430, [["A", 5, 30], ...phrase("BLOOD DRAW", 200)]),
      ocrLine(460, [...phrase("TOTAL", 200), ["|", 320, 40]]),
    ];
    const texts = pageFromOcr(blocks(lines), 1, 1000, 600).items.map((i) => i.text);
    expect(texts).not.toContain("RESP");
    expect(texts).toContain("BLOOD DRAW");
    expect(texts.some((t) => t.startsWith("A"))).toBe(false);
    expect(texts).toContain("TOTAL");
    expect(texts.some((t) => t.includes("|"))).toBe(false);
    expect(LOW_WORD_CONFIDENCE).toBe(80);
  });

  it("maps OCR confidence so anything doubtful falls under the review line", () => {
    const page = pageFromOcr(blocks([ocrLine(0, [["45.00", 0, 95], ["46.00", 200, 85], ["1,9O3.0O", 400, 95], ...phrase("LONG GOOD WORDS x", 600, 95)])]), 1, 1000, 50);
    const conf = Object.fromEntries(page.items.map((i) => [i.text, i.confidence]));
    expect(conf["45.00"]).toBe(1);
    expect(conf["46.00"]).toBeCloseTo(0.75);
    // A repaired word is never fully trusted.
    expect(conf["1,903.00"]).toBe(0.7);
  });

  it("caps a phrase's confidence near its weakest word", () => {
    const page = pageFromOcr(blocks([ocrLine(0, [...phrase("ACETAMINOPHEN INJECTION", 0, 96), ["IOMG", 232, 30]])]), 1, 500, 50);
    expect(page.items[0]!.text).toBe("ACETAMINOPHEN INJECTION IOMG");
    expect(page.items[0]!.confidence).toBeCloseTo(0.2 + 0.25);
  });

  it("reads a lone bar after a word as the letter I", () => {
    const page = pageFromOcr(blocks([ocrLine(0, [...phrase("TROPONIN", 0), ["|", 86, 95]])]), 1, 500, 50);
    expect(page.items[0]!.text).toBe("TROPONIN I");
  });

  it("handles empty OCR output", () => {
    expect(pageFromOcr(null, 1, 10, 10).items).toEqual([]);
    expect(pageFromOcr(blocks([{ words: [] }]), 1, 10, 10).items).toEqual([]);
  });
});

describe("photo quality", () => {
  const image = (w: number, h: number, f: (x: number, y: number) => number) => {
    const data = new Uint8ClampedArray(w * h);
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) data[y * w + x] = f(x, y);
    return data;
  };

  it("finds sharp text sharp and a smooth blur blurry, in any light", () => {
    const sharp = photoQuality(image(60, 60, (x, y) => ((x >> 2) + (y >> 2)) % 2 ? 250 : 20), 60, 60);
    expect(sharp.blurry).toBe(false);
    const blurry = photoQuality(image(60, 60, (x) => 120 + 100 * Math.sin(x / 15)), 60, 60);
    expect(blurry.blurry).toBe(true);
    const dim = photoQuality(image(60, 60, (x, y) => ((x >> 2) + (y >> 2)) % 2 ? 100 : 8), 60, 60);
    expect(dim.tooDark).toBe(true);
    expect(dim.sharpness).toBeCloseTo(sharp.sharpness, 1);
    expect(photoQuality(new Uint8ClampedArray(0), 0, 0).brightness).toBe(0);
  });

  it("explains a bad photo in plain words", () => {
    expect(qualityNote(1, { brightness: 200, sharpness: 1, tooDark: false, blurry: false })).toBeNull();
    expect(qualityNote(2, { brightness: 50, sharpness: 0, tooDark: true, blurry: true })).toMatch(/^Photo 2 looks dark and blurry/);
    expect(qualityNote(1, { brightness: 50, sharpness: 1, tooDark: true, blurry: false })).toMatch(/looks dark,/);
    expect(qualityNote(1, { brightness: 200, sharpness: 0, tooDark: false, blurry: true })).toMatch(/looks blurry,/);
  });

  it("converts color to gray", () => {
    expect([...toGray([255, 255, 255, 255, 0, 0, 0, 255, 255, 0, 0, 255])]).toEqual([255, 0, 76]);
  });
});

describe("OCR repairs", () => {
  it("fixes letters inside numbers only", () => {
    expect(repairNumberWord("1,9O3.0O")).toBe("1,903.00");
    expect(repairNumberWord("4I.50")).toBe("41.50");
    expect(repairNumberWord("2S.00")).toBe("25.00");
    expect(repairNumberWord("Sl")).toBe("Sl");
    expect(repairNumberWord("12.00")).toBe("12.00");
    expect(repairNumberWord("BOX")).toBe("BOX");
  });

  it("fixes digits read as letters before drug units", () => {
    expect(repairUnitWord("IMG")).toBe("1MG");
    expect(repairUnitWord("0.IMG")).toBe("0.1MG");
    expect(repairUnitWord("SML")).toBe("5ML");
    expect(repairUnitWord("SMALL")).toBe("SMALL");
  });

  it("turns misread drug codes back into J and Q codes on drug lines only", () => {
    expect(isDrugRevenue("0636")).toBe(true);
    expect(isDrugRevenue("0300")).toBe(false);
    expect(isDrugRevenue(undefined)).toBe(false);
    expect(repairDrugCode("12270", "0636", "MORPHINE")).toBe("J2270");
    expect(repairDrugCode("09967", undefined, "CONTRAST AGENT PER ML")).toBe("Q9967");
    // 00100–01999 are real anesthesia codes.
    expect(repairDrugCode("01999", "0636", "ANESTHESIA DRUG")).toBeNull();
    expect(repairDrugCode("12270", "0300", "LAB TEST")).toBeNull();
    expect(repairDrugCode("23456", "0636", "INJ")).toBeNull();
  });

  it("suggests readings of a code with a speck or an extra letter", () => {
    expect(codeCandidates("RA0429")).toContain("A0429");
    expect(codeCandidates("J0O131")).toContain("J0131");
    expect(codeCandidates("8OO53")).toContain("80053");
    expect(codeCandidates("74177")).toEqual([]);
  });

  it("puts back a lost decimal point in money", () => {
    expect(repairMoney("21735")).toBe("217.35");
    expect(repairMoney("(5640529)")).toBe("(56405.29)");
    expect(repairMoney("$1,925")).toBe("$19.25");
    expect(repairMoney("12")).toBeNull();
    expect(repairMoney("12.00")).toBeNull();
  });

  it("reads quantities with confusable characters", () => {
    expect(repairQuantity("S")).toBe(5);
    expect(repairQuantity("]")).toBe(1);
    expect(repairQuantity("1]")).toBe(1);
    expect(repairQuantity("O")).toBeNull();
    expect(repairQuantity("yi")).toBeNull();
    expect(repairQuantity("")).toBeNull();
    expect(repairQuantity("1234")).toBeNull();
  });

  it("suggests dates whose separators were lost or misread", () => {
    expect(repairDate("2026-1127")).toEqual(["2026-11-27"]);
    expect(repairDate("3162026")).toContain("3/16/2026");
    expect(repairDate("10725726")).toContain("10/25/26");
    expect(repairDate("hello")).toEqual([]);
  });
});

describe("photo clean-up", () => {
  const gray = (w: number, h: number, f: (x: number, y: number) => number): GrayImage => {
    const data = new Uint8ClampedArray(w * h);
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) data[y * w + x] = f(x, y);
    return { data, width: w, height: h };
  };

  it("sizes photos for reading", () => {
    expect(targetSize(4000, 3000)).toEqual({ width: 2400, height: 1800, scale: 0.6 });
    expect(targetSize(2000, 1500).scale).toBe(1);
    expect(targetSize(1000, 800)).toEqual({ width: 2000, height: 1600, scale: 2 });
  });

  it("resizes smoothly", () => {
    const img = gray(4, 4, (x) => (x < 2 ? 0 : 200));
    const small = resizeGray(img, 2, 2);
    expect([...small.data]).toEqual([0, 200, 0, 200]);
    expect(resizeGray(img, 4, 4)).toBe(img);
  });

  it("evens out a shadow so paper turns white and ink stays dark", () => {
    // Paper fading from 120 (shadow) to 230, with dark ink every 20 pixels.
    const img = gray(400, 400, (x, y) => (x % 20 < 3 && y % 20 < 3 ? 30 : 120 + (110 * x) / 400));
    const flat = flattenBackground(img);
    const paperLeft = flat.data[10 * 400 + 10]!;
    const paperRight = flat.data[10 * 400 + 390]!;
    expect(Math.abs(paperLeft - paperRight)).toBeLessThan(25);
    expect(paperLeft).toBeGreaterThan(220);
    expect(flat.data[0]!).toBeLessThan(110);
  });

  it("stretches contrast and runs every step", () => {
    const img = gray(100, 100, (x) => (x < 5 ? 90 : 240));
    const stretched = stretchContrast(img);
    expect(stretched.data[0]).toBe(0);
    expect(stretched.data[50]).toBe(255);
    const out = preprocess(gray(3000, 1000, () => 200));
    expect([out.width, out.height]).toEqual([3000, 1000]);
  });

  it("writes a PGM file the OCR engine can read", () => {
    const pgm = toPgm(gray(3, 2, () => 7));
    expect(new TextDecoder().decode(pgm.slice(0, 11))).toBe("P5\n3 2\n255\n");
    expect(pgm.length).toBe(11 + 6);
  });
});

describe("reading a photographed bill", () => {
  const row = (date: string, rev: string, code: string, desc: string, qty: string, price: string, amount: string, conf = 96): W[] => [
    [date, 50, conf],
    [rev, 200, conf],
    ...(code ? [[code, 300, conf] as W] : []),
    ...phrase(desc, 450, conf),
    [qty, 910, conf],
    [price, 1010, conf],
    [amount, 1210, conf],
  ];

  it("reads a clean photo exactly", () => {
    const doc = read([pageFromOcr(billPage([row("10/14/2026", "0300", "36415", "VENIPUNCTURE", "1", "45.00", "45.00"), row("10/14/2026", "0450", "99284", "ER VISIT LEVEL 4", "1", "954.00", "954.00")]), 1, 1400, 600)]);
    expect(doc.lines.map((l) => [l.date, l.revenueCode, l.code, l.description, l.units, l.amountCents])).toEqual([
      ["2026-10-14", "0300", "36415", "VENIPUNCTURE", 1, 4500],
      ["2026-10-14", "0450", "99284", "ER VISIT LEVEL 4", 1, 95400],
    ]);
    expect(doc.lines.every((l) => l.confidence >= 0.8)).toBe(true);
  });

  it("repairs common misreads and asks the person to check them", () => {
    const doc = read([
      pageFromOcr(
        billPage([
          row("3162026", "0636", "12270", "MORPHINE INJ UP TO 10MG", "S", "10.00", "50.00"),
          row("10/14/2026", "0258", "J7030", "SODIUM CHLORIDE 1000ML", "1", "217.35", "21735"),
          row("10/14/2026", "0636", "J2405", "ONDANSETRON INJ 1MG", "71", "62.00", "434.00"),
          row("ab1234x", "0300", "RA0429", "AMBULANCE", "yi", "", "100.00"),
          row("10/14/2026", "03O0", "", "OR SUPPLIES", "1", "", "20.00"),
        ]),
        1,
        1400,
        800,
      ),
    ]);
    const [morphine, saline, zofran, ambulance, supplies] = doc.lines;
    // "S" for 5 is confirmed by $50.00 at $10.00 each, so only the date and the code need checking.
    expect(morphine).toMatchObject({ date: "2026-03-16", code: "J2270", units: 5 });
    expect([flagged(morphine, "date"), flagged(morphine, "code"), flagged(morphine, "units")]).toEqual([true, true, false]);
    expect(saline).toMatchObject({ amountCents: 21735 });
    expect(flagged(saline, "amount")).toBe(true);
    // The quantity is worked out from the charge and the unit price.
    expect(zofran).toMatchObject({ units: 7 });
    expect(ambulance).toMatchObject({ code: "A0429", description: "AMBULANCE" });
    // The unreadable date takes the one above it, still marked for checking.
    expect(ambulance?.date).toBe("2026-10-14");
    expect([flagged(ambulance, "date"), flagged(ambulance, "units"), flagged(ambulance, "code")]).toEqual([true, true, true]);
    expect(flagged(supplies, "revenueCode")).toBe(true);
  });

  it("copes with a garbled header", () => {
    // "Cod#iCPCS" is "Code HCPCS" smudged; "Descripton" is missing a letter.
    const header: W[] = [...phrase("Service Date", 50), ["Rev", 200], ["Cod#iCPCS", 260, 40], ["Descripton", 450], ["Qty", 900], ...phrase("Unit Price", 1000), ["Charges", 1200]];
    const page = pageFromOcr(billPage([row("10/14/2026", "0300", "36415", "VENIPUNCTURE", "1", "45.00", "45.00")], header), 1, 1400, 600);
    const headerRow = buildRows(page).find((r) => r.text.includes("Qty"))!;
    // The garbled label keeps its column, and the codes under it are read by their shape.
    expect(detectHeader(headerRow)?.columns.map((c) => c.field)).toEqual(["date", "revenueCode", "remarks", "description", "units", "unitPrice", "amount"]);
    const [line] = read([page]).lines;
    expect(line).toMatchObject({ date: "2026-10-14", revenueCode: "0300", code: "36415", description: "VENIPUNCTURE" });
    expect(flagged(line, "code")).toBe(true);
  });

  it("takes back values that slid into the description, and checks bills with no header", () => {
    const page = pageFromOcr(
      blocks([
        ...Array.from({ length: 3 }, (_, i) => ocrLine(20 + i * 30, phrase("Example Hospital Billing Office", 50))),
        ocrLine(150, [["36415", 50], ["0300", 140], ...phrase("VENIPUNCTURE", 300), ["45.00", 900]]),
        ocrLine(180, [["10/14/2026", 50], ...phrase("0450 99284 ER VISIT", 300), ["954.00", 900]]),
        ocrLine(210, [["99213", 50], ["CT", 300], ...phrase("HEAD SCAN", 330), ["500.00", 900]]),
        ocrLine(240, [["12250", 50], ...phrase("MIDAZOLAM INJ 1MG", 300), ["18.69", 900]]),
      ]),
      1,
      1000,
      300,
    );
    const lines = read([page]).lines;
    expect(lines[0]).toMatchObject({ code: "36415", revenueCode: "0300", description: "VENIPUNCTURE" });
    expect(lines[1]).toMatchObject({ revenueCode: "0450", code: "99284", description: "ER VISIT" });
    // "CT" starts the description here, so it isn't a modifier.
    expect(lines[2]).toMatchObject({ code: "99213", modifiers: [], description: "CT HEAD SCAN" });
    expect(lines[3]).toMatchObject({ code: "J2250", codeType: "hcpcs" });
    expect(lines.every((l) => flagged(l, "description"))).toBe(true);
  });

  it("applies OCR repairs only to scanned pages of a mixed PDF", () => {
    const text: PageText = {
      page: 1,
      width: 600,
      height: 300,
      items: [
        { text: "Date", x: 10, y: 10, width: 30, height: 10 },
        { text: "Code", x: 100, y: 10, width: 30, height: 10 },
        { text: "Description", x: 200, y: 10, width: 60, height: 10 },
        { text: "Charges", x: 500, y: 10, width: 40, height: 10 },
        { text: "10/14/2026", x: 10, y: 30, width: 50, height: 10 },
        { text: "36415", x: 100, y: 30, width: 30, height: 10 },
        { text: "VENIPUNCTURE", x: 200, y: 30, width: 70, height: 10 },
        { text: "21735", x: 500, y: 30, width: 30, height: 10 },
      ],
    };
    const doc = readPages([text], { name: "pdf", source: "pdf-text" });
    expect(doc.lines).toHaveLength(0);
  });
});

describe("photos with damaged headers and stray marks", () => {
  const row = (date: string, rev: string, code: string, desc: string, amount: string): W[] => [[date, 50], [rev, 200], [code, 300], ...phrase(desc, 450), ["1", 910], ["10.00", 1010], [amount, 1210]];

  it("matches header labels OCR misspelled by a letter", () => {
    expect(fuzzyHeaderField("Sve Date")).toBe("date");
    expect(fuzzyHeaderField("tem Description")).toBe("description");
    expect(fuzzyHeaderField("Quantlty")).toBe("units");
    expect(fuzzyHeaderField("Banana")).toBeNull();
    expect(fuzzyHeaderField("Unit")).toBeNull();
    const header: W[] = [...phrase("Sve Date", 50), ["Rev", 200], ["Code", 300], ...phrase("tem Description", 450), ["Qty", 900], ...phrase("Unit Price", 1000), ["Charges", 1200]];
    const [line] = read([pageFromOcr(billPage([row("10/14/2026", "0300", "36415", "VENIPUNCTURE", "10.00")], header), 1, 1400, 600)]).lines;
    expect(line).toMatchObject({ date: "2026-10-14", description: "VENIPUNCTURE" });
  });

  it("ignores a smudge in the header row instead of making it a column", () => {
    const header: W[] = [["Date", 50], ["Rev", 200], ["Code", 300], ...phrase("Description", 450), ["PRR", 700, 9], ["Qty", 900], ...phrase("Unit Price", 1000), ["Charges", 1200]];
    const [line] = read([pageFromOcr(billPage([row("10/14/2026", "0300", "36415", "ROOM & BOARD SEMI-PRIVATE", "10.00")], header), 1, 1400, 600)]).lines;
    expect(line?.description).toBe("ROOM & BOARD SEMI-PRIVATE");
  });

  it("ignores specks outside the table, so department headings still count", () => {
    const page = pageFromOcr(
      billPage([
        [...phrase("0300 LABORATORY", 50), ["3", 1700]],
        [["10/14/2026", 50], ["36415", 300], ...phrase("VENIPUNCTURE", 450), ["1", 910], ["10.00", 1010], ["10.00", 1210]],
      ]),
      1,
      1800,
      600,
    );
    expect(read([page]).lines[0]).toMatchObject({ revenueCode: "0300", code: "36415" });
  });

  it("reads a whole date from a column with an unreadable label, and keeps smudged dates out of descriptions", () => {
    const header: W[] = [["Dxq#7", 50], ["Rev", 200], ["Code", 300], ...phrase("Description", 450), ["Qty", 900], ...phrase("Unit Price", 1000), ["Charges", 1200]];
    const page = pageFromOcr(
      billPage(
        [
          [...phrase("Aug 6, 2026", 50), ["0300", 200], ["36415", 300], ...phrase("VENIPUNCTURE", 450), ["1", 910], ["10.00", 1010], ["10.00", 1210]],
        ],
        header,
      ),
      1,
      1400,
      600,
    );
    expect(read([page]).lines[0]).toMatchObject({ date: "2026-08-06", description: "VENIPUNCTURE" });
    const smudged = read([pageFromOcr(billPage([[...phrase("oct 17, 202%", 50), ["0306", 200], ["87804", 300], ...phrase("FLU TEST", 450), ["1", 910], ["10.00", 1010], ["10.00", 1210]]]), 1, 1400, 600)]).lines[0];
    expect(smudged?.description).toBe("FLU TEST");
    expect(flagged(smudged, "date")).toBe(true);
  });
});

describe("dates outside the stay", () => {
  it("are marked for checking on photos, where they're usually misread digits", () => {
    const page = pageFromOcr(
      blocks([
        ocrLine(40, phrase("Example Hospital", 50)),
        ocrLine(70, phrase("Statement Date: 08/01/2026", 50)),
        ocrLine(100, phrase("Dates of Service: 07/07/2026 - 07/08/2026", 50)),
        ocrLine(150, [["Date", 50], ["Code", 300], ...phrase("Description", 450), ["Charges", 1200]]),
        ocrLine(190, [["07/17/2026", 50], ["36415", 300], ...phrase("VENIPUNCTURE", 450), ["45.00", 1210]]),
        ocrLine(220, [["07/07/2026", 50], ["85025", 300], ...phrase("CBC W AUTO DIFF", 450), ["186.00", 1210]]),
      ]),
      1,
      1400,
      400,
    );
    const [outside, inside] = read([page]).lines;
    expect(flagged(outside, "date")).toBe(true);
    expect(flagged(inside, "date")).toBe(false);
  });
});

describe("self-hosted OCR files", () => {
  it("match the installed packages", () => {
    const version = (pkg: string) => JSON.parse(readFileSync(path.join("node_modules", pkg, "package.json"), "utf8")).version as string;
    expect(OCR_VERSIONS).toEqual({ tesseract: version("tesseract.js"), core: version("tesseract.js-core"), eng: version("@tesseract.js-data/eng") });
    expect(OCR_ASSET_DIR).toBe(`ocr/${OCR_VERSIONS.tesseract}-${OCR_VERSIONS.core}-${OCR_VERSIONS.eng}`);
    expect(readFileSync(path.join("node_modules", "@tesseract.js-data", "eng", OCR_MODEL_FOLDER, "eng.traineddata.gz")).length).toBeLessThan(4_000_000);
    const pkg = JSON.parse(readFileSync("package.json", "utf8"));
    expect(pkg.dependencies["tesseract.js"]).toBe(OCR_VERSIONS.tesseract);
    expect(pkg.dependencies["@tesseract.js-data/eng"]).toBe(OCR_VERSIONS.eng);
  });
});
