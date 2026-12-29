/**
 * Dates are ISO calendar dates ("YYYY-MM-DD") with no time zone. All math is
 * done on whole days in UTC so daylight saving time never shifts a deadline.
 */

export type IsoDate = string;

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
  may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9,
  september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function pad(n: number, width = 2): string {
  return String(n).padStart(width, "0");
}

export function isValidDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1) return false;
  return day <= daysInMonth(year, month);
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function toIso(year: number, month: number, day: number): IsoDate | null {
  return isValidDate(year, month, day) ? `${year}-${pad(month)}-${pad(day)}` : null;
}

/** Expands a two-digit year. Years up to `pivot` are 20xx, later ones are 19xx. */
function expandYear(twoDigit: number, pivot: number): number {
  return twoDigit <= pivot ? 2000 + twoDigit : 1900 + twoDigit;
}

export type ParseDateOptions = {
  /** Year to use when the text has no year, e.g. "03/14". */
  referenceYear?: number;
  /** Two-digit years up to this value are read as 20xx. Defaults to this year + 1. */
  pivot?: number;
};

/**
 * Parses the date formats that appear on US medical bills:
 * 03/14/2026, 3/14/26, 03-14-2026, 2026-03-14, Mar 14, 2026, 14 Mar 2026,
 * 14-MAR-26, MAR 14 2026, 03/14 (with a reference year), 03142026.
 */
export function parseDate(input: string, options: ParseDateOptions = {}): IsoDate | null {
  const text = input.trim().replace(/\s+/g, " ").replace(/[.,]$/, "");
  if (!text) return null;
  const pivot = options.pivot ?? (new Date().getUTCFullYear() % 100) + 1;

  let m = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2}|\d{4})$/.exec(text);
  if (m) {
    const year = m[3]!.length === 2 ? expandYear(Number(m[3]), pivot) : Number(m[3]);
    return toIso(year, Number(m[1]), Number(m[2]));
  }
  m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  if (m) return toIso(Number(m[1]), Number(m[2]), Number(m[3]));

  m = /^(\d{2})(\d{2})(\d{4})$/.exec(text);
  if (m) return toIso(Number(m[3]), Number(m[1]), Number(m[2]));

  // "Sep 10, 2026", "Sep 10 2026" and "Sep 10,2026" (some bills print no space after the comma).
  m = /^([A-Za-z]{3,9})\.? (\d{1,2})(?:, ?| )(\d{4}|\d{2})$/.exec(text);
  if (m && MONTHS[m[1]!.toLowerCase()]) {
    const year = m[3]!.length === 2 ? expandYear(Number(m[3]), pivot) : Number(m[3]);
    return toIso(year, MONTHS[m[1]!.toLowerCase()]!, Number(m[2]));
  }
  m = /^(\d{1,2})[ \-]([A-Za-z]{3,9})\.?[ \-,]+(\d{4}|\d{2})$/.exec(text);
  if (m && MONTHS[m[2]!.toLowerCase()]) {
    const year = m[3]!.length === 2 ? expandYear(Number(m[3]), pivot) : Number(m[3]);
    return toIso(year, MONTHS[m[2]!.toLowerCase()]!, Number(m[1]));
  }
  m = /^(\d{1,2})[/\-](\d{1,2})$/.exec(text);
  if (m && options.referenceYear) return toIso(options.referenceYear, Number(m[1]), Number(m[2]));

  return null;
}

/** True if the text could be a date by itself (used to spot date columns). */
export function looksLikeDate(input: string): boolean {
  return parseDate(input, { referenceYear: 2000 }) !== null;
}

function toUtc(date: IsoDate): number {
  const [y, mo, d] = date.split("-").map(Number) as [number, number, number];
  return Date.UTC(y, mo - 1, d);
}

function fromUtc(ms: number): IsoDate {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

const DAY_MS = 86_400_000;

export function addDays(date: IsoDate, days: number): IsoDate {
  return fromUtc(toUtc(date) + days * DAY_MS);
}

/** Adds calendar months, clamping to the last day of a shorter month (Jan 31 + 1 month = Feb 28/29). */
export function addMonths(date: IsoDate, months: number): IsoDate {
  const [y, mo, d] = date.split("-").map(Number) as [number, number, number];
  const total = y * 12 + (mo - 1) + months;
  const year = Math.floor(total / 12);
  const month = (total % 12) + 1;
  return `${year}-${pad(month)}-${pad(Math.min(d, daysInMonth(year, month)))}`;
}

/** Whole days from a to b (positive when b is later). */
export function daysBetween(a: IsoDate, b: IsoDate): number {
  return Math.round((toUtc(b) - toUtc(a)) / DAY_MS);
}

export function compareDates(a: IsoDate, b: IsoDate): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function dayOfWeek(date: IsoDate): number {
  return new Date(toUtc(date)).getUTCDay();
}

function nthWeekday(year: number, month: number, weekday: number, n: number): IsoDate {
  const first = toUtc(`${year}-${pad(month)}-01`);
  const firstDow = new Date(first).getUTCDay();
  const offset = (weekday - firstDow + 7) % 7;
  return fromUtc(first + (offset + (n - 1) * 7) * DAY_MS);
}

function lastWeekday(year: number, month: number, weekday: number): IsoDate {
  const last = toUtc(`${year}-${pad(month)}-${pad(daysInMonth(year, month))}`);
  const lastDow = new Date(last).getUTCDay();
  return fromUtc(last - ((lastDow - weekday + 7) % 7) * DAY_MS);
}

function observed(date: IsoDate): IsoDate {
  const dow = dayOfWeek(date);
  if (dow === 6) return addDays(date, -1);
  if (dow === 0) return addDays(date, 1);
  return date;
}

/**
 * US federal holidays (5 U.S.C. 6103) as observed by federal offices.
 * Used for "business day" deadlines.
 */
export function federalHolidays(year: number): Set<IsoDate> {
  return new Set([
    observed(`${year}-01-01`),
    nthWeekday(year, 1, 1, 3),
    nthWeekday(year, 2, 1, 3),
    lastWeekday(year, 5, 1),
    observed(`${year}-06-19`),
    observed(`${year}-07-04`),
    nthWeekday(year, 9, 1, 1),
    nthWeekday(year, 10, 1, 2),
    observed(`${year}-11-11`),
    nthWeekday(year, 11, 4, 4),
    observed(`${year}-12-25`),
    // New Year's Day of the next year can be observed on Dec 31 of this year.
    ...(dayOfWeek(`${year + 1}-01-01`) === 6 ? [`${year}-12-31`] : []),
  ]);
}

export function isBusinessDay(date: IsoDate): boolean {
  const dow = dayOfWeek(date);
  if (dow === 0 || dow === 6) return false;
  return !federalHolidays(Number(date.slice(0, 4))).has(date);
}

/** Adds business days (skipping weekends and federal holidays). */
export function addBusinessDays(date: IsoDate, days: number): IsoDate {
  let current = date;
  let remaining = Math.abs(days);
  const step = days >= 0 ? 1 : -1;
  while (remaining > 0) {
    current = addDays(current, step);
    if (isBusinessDay(current)) remaining -= 1;
  }
  return current;
}

/** "March 14, 2026" */
export function formatLongDate(date: IsoDate): string {
  const [y, mo, d] = date.split("-").map(Number) as [number, number, number];
  return `${MONTH_NAMES[mo - 1]} ${d}, ${y}`;
}

/** "03/14/2026" */
export function formatShortDate(date: IsoDate): string {
  const [y, mo, d] = date.split("-");
  return `${mo}/${d}/${y}`;
}

/** Today's date in the person's own time zone, as an ISO date. */
export function todayLocal(now: Date = new Date()): IsoDate {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
