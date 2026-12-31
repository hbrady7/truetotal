import { describe, expect, it } from "vitest";
import {
  addBusinessDays,
  addDays,
  addMonths,
  daysBetween,
  federalHolidays,
  formatLongDate,
  formatShortDate,
  isBusinessDay,
  looksLikeDate,
  parseDate,
  todayLocal,
} from "@/lib/dates";

describe("parseDate", () => {
  it.each([
    ["03/14/2026", "2026-03-14"],
    ["3/4/2026", "2026-03-04"],
    ["3/4/26", "2026-03-04"],
    ["03-14-2026", "2026-03-14"],
    ["03.14.2026", "2026-03-14"],
    ["2026-03-14", "2026-03-14"],
    ["Mar 14, 2026", "2026-03-14"],
    ["March 14 2026", "2026-03-14"],
    ["Sept. 2, 2026", "2026-09-02"],
    ["Sep 10,2026", "2026-09-10"],
    ["14 Mar 2026", "2026-03-14"],
    ["14-MAR-26", "2026-03-14"],
    ["03142026", "2026-03-14"],
    ["02/29/2024", "2024-02-29"],
  ])("reads %s", (text, iso) => {
    expect(parseDate(text, { pivot: 30 })).toBe(iso);
  });

  it("reads two-digit years around the pivot", () => {
    expect(parseDate("01/02/31", { pivot: 30 })).toBe("1931-01-02");
    expect(parseDate("01/02/30", { pivot: 30 })).toBe("2030-01-02");
  });

  it("uses a reference year when the year is missing", () => {
    expect(parseDate("03/14", { referenceYear: 2026 })).toBe("2026-03-14");
    expect(parseDate("03/14")).toBeNull();
  });

  it.each(["02/30/2026", "13/01/2026", "00/10/2026", "2026-02-29", "hello", "", "99284", "1/2/3"])(
    "rejects %j",
    (text) => {
      expect(parseDate(text, { pivot: 30 })).toBeNull();
    },
  );

  it("spots date-looking text", () => {
    expect(looksLikeDate("03/14/26")).toBe(true);
    expect(looksLikeDate("03/14")).toBe(true);
    expect(looksLikeDate("$14.00")).toBe(false);
  });
});

describe("date math", () => {
  it("adds days across months and years", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDays("2024-03-01", -1)).toBe("2024-02-29");
  });

  it("adds months and clamps to the end of shorter months", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2024-01-31", 1)).toBe("2024-02-29");
    expect(addMonths("2026-10-15", 4)).toBe("2027-02-15");
    expect(addMonths("2026-03-15", -3)).toBe("2025-12-15");
  });

  it("counts days between dates", () => {
    expect(daysBetween("2026-01-01", "2026-12-31")).toBe(364);
    expect(daysBetween("2026-03-14", "2026-03-01")).toBe(-13);
  });

  it("knows the 2026 federal holidays, including observed days", () => {
    const holidays = federalHolidays(2026);
    for (const day of [
      "2026-01-01", "2026-01-19", "2026-02-16", "2026-05-25", "2026-06-19",
      "2026-07-03", "2026-09-07", "2026-10-12", "2026-11-11", "2026-11-26", "2026-12-25",
    ]) {
      expect(holidays.has(day), day).toBe(true);
    }
    expect(holidays.size).toBe(11);
  });

  it("observes New Year's Day on the Friday before when it falls on Saturday", () => {
    // January 1, 2028 is a Saturday.
    expect(federalHolidays(2027).has("2027-12-31")).toBe(true);
  });

  it("adds business days, skipping weekends and holidays", () => {
    expect(isBusinessDay("2026-07-03")).toBe(false);
    expect(addBusinessDays("2026-07-02", 1)).toBe("2026-07-06");
    expect(addBusinessDays("2026-12-24", 1)).toBe("2026-12-28");
    expect(addBusinessDays("2026-03-16", 10)).toBe("2026-03-30");
    expect(addBusinessDays("2026-03-16", -1)).toBe("2026-03-13");
  });

  it("formats dates for people", () => {
    expect(formatLongDate("2026-03-14")).toBe("March 14, 2026");
    expect(formatShortDate("2026-03-14")).toBe("03/14/2026");
    expect(todayLocal(new Date(2026, 2, 4, 23, 59))).toBe("2026-03-04");
  });
});
