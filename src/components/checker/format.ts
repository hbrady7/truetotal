import { formatLongDate } from "@/lib/dates";
import type { LineField } from "@/lib/model";
import { formatUSD } from "@/lib/money";

export const FIELD_NAMES: Record<LineField, string> = {
  date: "date",
  revenueCode: "revenue code",
  code: "code",
  modifiers: "modifiers",
  description: "description",
  units: "quantity",
  amount: "amount",
};

export function listFields(fields: LineField[]): string {
  const names = fields.map((f) => FIELD_NAMES[f]);
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

export function showDate(date: string | undefined): string {
  return date ? formatLongDate(date) : "No date";
}

export function showMoney(cents: number | undefined): string {
  return cents === undefined ? "—" : formatUSD(cents);
}

export function centsToInput(cents: number | undefined): string {
  if (cents === undefined) return "";
  const sign = cents < 0 ? "-" : "";
  return `${sign}${(Math.abs(cents) / 100).toFixed(2)}`;
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}
