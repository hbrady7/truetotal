import { describe, expect, it } from "vitest";
import {
  dollarsToCents,
  formatAmount,
  formatUSD,
  looksLikeMoneyWithCents,
  multiplyCents,
  parseMoney,
  sumCents,
} from "@/lib/money";

describe("parseMoney", () => {
  it.each([
    ["$1,234.56", 123456],
    ["1234.56", 123456],
    ["1,234", 123400],
    ["$ 1,234.56", 123456],
    ["US$12.00", 1200],
    [".50", 50],
    ["0.5", 50],
    ["$0.00", 0],
    ["12", 1200],
    ["1,000,000.01", 100000001],
  ])("reads %s as %i cents", (text, cents) => {
    expect(parseMoney(text)).toBe(cents);
  });

  it.each([
    ["(12.00)", -1200],
    ["-$5.00", -500],
    ["$-5.00", -500],
    ["- 5.00", -500],
    ["5.00-", -500],
    ["5.00 CR", -500],
    ["5.00CR", -500],
    ["$12.34cr", -1234],
  ])("reads the credit %s as negative", (text, cents) => {
    expect(parseMoney(text)).toBe(cents);
  });

  it("never returns negative zero", () => {
    expect(Object.is(parseMoney("(0.00)"), -0)).toBe(false);
  });

  it.each(["", "abc", "$", "-", "1,23", "12.345", "(5.00", "5.00)", "12/03", "1.2.3", "$1,23,456.00"])(
    "rejects %j",
    (text) => {
      expect(parseMoney(text)).toBeNull();
    },
  );
});

describe("formatting and math", () => {
  it("formats cents as dollars", () => {
    expect(formatUSD(123456)).toBe("$1,234.56");
    expect(formatUSD(-500)).toBe("-$5.00");
    expect(formatUSD(0)).toBe("$0.00");
    expect(formatAmount(123456)).toBe("1,234.56");
  });

  it("adds cents exactly", () => {
    expect(sumCents([10, 20, 30])).toBe(60);
    expect(sumCents([])).toBe(0);
  });

  it("multiplies and rounds half away from zero", () => {
    expect(multiplyCents(1050, 3)).toBe(3150);
    expect(multiplyCents(333, 1.5)).toBe(500);
    expect(multiplyCents(-333, 1.5)).toBe(-500);
  });

  it("converts typed dollars without floating-point drift", () => {
    expect(dollarsToCents(0.1 + 0.2)).toBe(30);
    expect(dollarsToCents(12.5)).toBe(1250);
    expect(dollarsToCents(-1.005)).toBe(-100);
  });

  it("spots amounts printed with cents", () => {
    expect(looksLikeMoneyWithCents("$12.00")).toBe(true);
    expect(looksLikeMoneyWithCents("99284")).toBe(false);
  });
});
