/**
 * The passcode lock, with the browser's Web Crypto: AES-GCM (256-bit) with a
 * key derived from the passcode by PBKDF2-SHA-256 at 600,000 iterations
 * (C.9). The passcode itself is never stored. Without it, a locked case can't
 * be opened by anyone, including us.
 */
import type { Sealed } from "./schema";

export const PBKDF2_ITERATIONS = 600_000;
const SALT_BYTES = 16;
const IV_BYTES = 12;

export class WrongPasscode extends Error {
  constructor() {
    super("That passcode doesn't open this case.");
  }
}

export function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

export function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text);
  const out = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

function randomBytes(n: number): Uint8Array<ArrayBuffer> {
  return crypto.getRandomValues(new Uint8Array(new ArrayBuffer(n)));
}

/** A key held in memory while a locked case is open, so saving again doesn't ask for the passcode. */
export type CaseKey = { key: CryptoKey; salt: string; iterations: number };

export async function deriveKey(passcode: string, salt?: string, iterations = PBKDF2_ITERATIONS): Promise<CaseKey> {
  const saltBytes = salt ? fromBase64(salt) : randomBytes(SALT_BYTES);
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(passcode.normalize("NFC")), "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: saltBytes, iterations },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  return { key, salt: toBase64(saltBytes), iterations };
}

/** Encrypts a value with a fresh random IV. */
export async function seal(value: unknown, caseKey: CaseKey): Promise<Sealed> {
  const iv = randomBytes(IV_BYTES);
  const plaintext = new TextEncoder().encode(JSON.stringify(value));
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, caseKey.key, plaintext));
  return { alg: "AES-GCM", kdf: "PBKDF2-SHA-256", iterations: caseKey.iterations, salt: caseKey.salt, iv: toBase64(iv), ciphertext: toBase64(ciphertext) };
}

/** Decrypts with a passcode (or a key already derived for this salt). Throws WrongPasscode if it doesn't match. */
export async function unseal(sealed: Sealed, passcodeOrKey: string | CaseKey): Promise<{ value: unknown; caseKey: CaseKey }> {
  const caseKey =
    typeof passcodeOrKey === "string" ? await deriveKey(passcodeOrKey, sealed.salt, sealed.iterations) : passcodeOrKey;
  try {
    const plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromBase64(sealed.iv) }, caseKey.key, fromBase64(sealed.ciphertext));
    return { value: JSON.parse(new TextDecoder().decode(plaintext)), caseKey };
  } catch {
    // AES-GCM checks integrity, so a wrong key (or a changed file) fails here.
    throw new WrongPasscode();
  }
}

/** Passcodes need at least 6 characters; longer phrases are stronger. */
export function passcodeProblem(passcode: string, confirm: string): string | null {
  if (passcode.length < 6) return "Use at least 6 characters.";
  if (passcode !== confirm) return "The two passcodes don't match.";
  return null;
}
