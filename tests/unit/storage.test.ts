import { describe, expect, it } from "vitest";
import { caseFileName, caseFileText, DamagedCase, defaultCaseName, newCase, parseCaseFile, summarize, unsealCase } from "@/lib/storage/case-file";
import { deriveKey, fromBase64, passcodeProblem, PBKDF2_ITERATIONS, seal, toBase64, unseal, WrongPasscode } from "@/lib/storage/crypto";
import { AnswersSchema, SavedCaseSchema } from "@/lib/storage/schema";
import { manualDocument } from "@/lib/checker/state";
import type { CaseDocument } from "@/lib/model";

const bill = (): CaseDocument => {
  const d = manualDocument();
  return {
    ...d,
    header: { ...d.header, provider: "Example Hospital", serviceFromDate: "2026-10-14", totals: { amountDueCents: 418250 } },
  };
};

describe("passcode lock", () => {
  it("uses PBKDF2-SHA-256 with at least 600,000 iterations and AES-GCM", async () => {
    expect(PBKDF2_ITERATIONS).toBeGreaterThanOrEqual(600_000);
    const key = await deriveKey("correct horse");
    const sealed = await seal({ secret: "account 123" }, key);
    expect(sealed).toMatchObject({ alg: "AES-GCM", kdf: "PBKDF2-SHA-256", iterations: 600_000 });
    expect(fromBase64(sealed.salt)).toHaveLength(16);
    expect(fromBase64(sealed.iv)).toHaveLength(12);
    expect(sealed.ciphertext).not.toContain("account");
    const opened = await unseal(sealed, "correct horse");
    expect(opened.value).toEqual({ secret: "account 123" });
    // The key from an unlock opens later saves without the passcode again.
    expect((await unseal(await seal({ n: 2 }, opened.caseKey), opened.caseKey)).value).toEqual({ n: 2 });
  });

  it("refuses a wrong passcode and a changed file", async () => {
    const key = await deriveKey("correct horse");
    const sealed = await seal({ a: 1 }, key);
    await expect(unseal(sealed, "wrong horse")).rejects.toBeInstanceOf(WrongPasscode);
    const bytes = fromBase64(sealed.ciphertext);
    bytes[0] = bytes[0]! ^ 1;
    await expect(unseal({ ...sealed, ciphertext: toBase64(bytes) }, key)).rejects.toBeInstanceOf(WrongPasscode);
  });

  it("uses a fresh salt per key and a fresh IV per save", async () => {
    const [a, b] = await Promise.all([deriveKey("same"), deriveKey("same")]);
    expect(a.salt).not.toBe(b.salt);
    const [s1, s2] = await Promise.all([seal({ x: 1 }, a), seal({ x: 1 }, a)]);
    expect(s1.iv).not.toBe(s2.iv);
  });

  it("checks new passcodes", () => {
    expect(passcodeProblem("abc", "abc")).toMatch(/at least 6/);
    expect(passcodeProblem("abcdef", "abcdeg")).toMatch(/don't match/);
    expect(passcodeProblem("abcdef", "abcdef")).toBeNull();
  });
});

describe("saved cases and case files", () => {
  it("makes a new case with a sensible name and a first timeline entry", () => {
    const c = newCase([bill()], { zip: "43210" }, "", new Date("2026-12-29T15:00:00Z"));
    expect(c.name).toBe("Example Hospital, Oct 14, 2026");
    expect(c.timeline[0]).toMatchObject({ kind: "created", date: "2026-12-29" });
    expect(SavedCaseSchema.parse(c)).toBeTruthy();
    expect(defaultCaseName([], new Date("2026-12-29T15:00:00Z"))).toBe("Medical bill, Dec 29, 2026");
  });

  it("summarizes a case, and shows nothing about a locked one", () => {
    const c = newCase([bill()], {}, "My ER visit");
    c.reminders = [
      { id: "b", date: "2027-03-01", title: "Appeal by", basis: "", done: false },
      { id: "a", date: "2027-01-15", title: "Ask for help by", basis: "", done: false },
      { id: "c", date: "2027-01-01", title: "Done already", basis: "", done: true },
    ];
    expect(summarize(c)).toMatchObject({ name: "My ER visit", documentCount: 1, amountDueCents: 418250, nextReminder: { date: "2027-01-15" } });
    expect(summarize(c, true)).toEqual({ id: c.id, locked: true, createdAt: c.createdAt, updatedAt: c.updatedAt });
  });

  it("exports and imports a case file, plain or locked", async () => {
    const c = newCase([bill()], { coverage: "none" }, "Case");
    const plain = parseCaseFile(await caseFileText(c));
    expect(plain.locked).toBe(false);
    expect(plain.locked === false && plain.case.answers).toEqual({ coverage: "none" });

    const key = await deriveKey("passphrase here");
    const text = await caseFileText(c, key);
    expect(text).not.toContain("Example Hospital");
    const locked = parseCaseFile(text);
    expect(locked.locked).toBe(true);
    if (locked.locked) {
      await expect(unsealCase(locked.sealed, "nope nope")).rejects.toBeInstanceOf(WrongPasscode);
      expect((await unsealCase(locked.sealed, "passphrase here")).case.name).toBe("Case");
      // A sealed payload that isn't a case is reported as damaged.
      await expect(unsealCase(await seal({ not: "a case" }, key), key)).rejects.toBeInstanceOf(DamagedCase);
    }
    expect(caseFileName(c, false)).toBe("case.truetotal.json");
    expect(caseFileName(c, true)).toBe("locked-case.truetotal.json");
  });

  it("rejects files that aren't case files", () => {
    expect(() => parseCaseFile("not json")).toThrow(DamagedCase);
    expect(() => parseCaseFile(JSON.stringify({ format: "something-else" }))).toThrow(DamagedCase);
    expect(() => parseCaseFile(JSON.stringify({ format: "truetotal-case-file", version: 1, locked: true, sealed: { alg: "AES-GCM", kdf: "PBKDF2-SHA-256", iterations: 1000, salt: "", iv: "", ciphertext: "" } }))).toThrow(DamagedCase);
  });

  it("drops unknown answers and refuses bad ones from imported files", () => {
    expect(AnswersSchema.parse({ zip: "43210", surprise: "x" })).toEqual({ zip: "43210" });
    expect(AnswersSchema.safeParse({ zip: "abc" }).success).toBe(false);
    expect(AnswersSchema.safeParse({ householdSize: 0 }).success).toBe(false);
  });
});
