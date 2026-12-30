/**
 * Reads the state rights data at build time (server only). The pages under
 * /states are generated from these files, so they always match what the
 * checker uses.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { STATE_CODES, type StateCode, type StateData, StateDataSchema } from "./schema";

export function isStateSlug(slug: string): boolean {
  return (STATE_CODES as readonly string[]).includes(slug.toUpperCase());
}

export function loadState(slug: string): StateData | null {
  if (!isStateSlug(slug)) return null;
  const file = path.join(process.cwd(), "data", "states", `${slug.toLowerCase()}.json`);
  return StateDataSchema.parse(JSON.parse(readFileSync(file, "utf8")));
}

export function allStates(): StateData[] {
  return STATE_CODES.map((code: StateCode) => loadState(code)!).sort((a, b) => a.name.localeCompare(b.name));
}
