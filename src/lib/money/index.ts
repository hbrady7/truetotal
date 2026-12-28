/**
 * Money is always an integer number of cents. Never use floating-point dollars.
 */

export type Cents = number;

const MONEY_RE =
  /^(?<lead>-|\()?\s*(?:US)?\$?\s*(?<lead2>-)?\s*(?<int>\d{1,3}(?:,\d{3})+|\d+)?(?:\.(?<frac>\d{1,2}))?\s*(?<trail>-|\)|CR|cr|Cr)?$/;

/**
 * Parses a printed US money amount into integer cents.
 * Accepts "$1,234.56", "1234.56", "1,234", "(12.00)", "-$5.00", "$-5.00", "5.00-", "5.00 CR".
 * Returns null when the text is not a money amount.
 */
export function parseMoney(input: string): Cents | null {
  const text = input.trim().replace(/\s+/g, " ").replace(/^\$\s+/, "$");
  if (!text) return null;
  const match = MONEY_RE.exec(text);
  if (!match?.groups) return null;
  const { lead, lead2, int, frac, trail } = match.groups;
  if (int === undefined && frac === undefined) return null;
  // Parentheses must be balanced: "(5.00)" is negative, "(5.00" is not money.
  if ((lead === "(") !== (trail === ")")) return null;
  const whole = int ? Number.parseInt(int.replace(/,/g, ""), 10) : 0;
  const fraction = frac ? Number.parseInt(frac.padEnd(2, "0"), 10) : 0;
  if (!Number.isSafeInteger(whole)) return null;
  const cents = whole * 100 + fraction;
  const credit = trail !== undefined && /^cr$/i.test(trail);
  const negative = lead === "-" || lead === "(" || lead2 === "-" || trail === "-" || credit;
  return negative && cents !== 0 ? -cents : cents;
}

/** True when the text looks like a money amount with cents (e.g. "12.00" or "$1,200.00"). */
export function looksLikeMoneyWithCents(input: string): boolean {
  return /\d\.\d{2}\b/.test(input) && parseMoney(input) !== null;
}

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

/** Formats cents as US dollars, e.g. 123456 -> "$1,234.56", -500 -> "-$5.00". */
export function formatUSD(cents: Cents): string {
  return usd.format(cents / 100);
}

/** Formats cents without the dollar sign, e.g. 123456 -> "1,234.56". */
export function formatAmount(cents: Cents): string {
  return formatUSD(cents).replace("$", "");
}

export function sumCents(values: Iterable<Cents>): Cents {
  let total = 0;
  for (const value of values) total += value;
  return total;
}

/** Multiplies cents by a whole or fractional quantity and rounds half away from zero. */
export function multiplyCents(cents: Cents, quantity: number): Cents {
  const product = cents * quantity;
  return Math.sign(product) * Math.round(Math.abs(product));
}

/** Rounds a dollar amount typed by a person (e.g. "12.5") into cents. */
export function dollarsToCents(dollars: number): Cents {
  return Math.sign(dollars) * Math.round(Math.abs(dollars) * 100);
}
