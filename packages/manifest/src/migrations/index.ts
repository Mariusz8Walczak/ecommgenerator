import { SCHEMA_VERSION } from "../schema.js";

/**
 * Schema migrations vN -> vN+1 as pure functions (FR-001-08). schemaVersion 1 is the first version,
 * so the table is empty; add `2: (m) => ...` together with a test when schemaVersion 2 arrives.
 */
type Migration = (m: Record<string, unknown>) => Record<string, unknown>;
export const migrations: Record<number, Migration> = {};

export function migrate(input: Record<string, unknown>, fromVersion: number): Record<string, unknown> {
  if (fromVersion > SCHEMA_VERSION) throw new Error(`schemaVersion ${fromVersion} jest nowszy niż obsługiwany (${SCHEMA_VERSION}). Zaktualizuj generator.`);
  if (!Number.isInteger(fromVersion) || fromVersion < 1) throw new Error(`Nieznany schemaVersion ${fromVersion}.`);
  let m = input;
  for (let v = fromVersion + 1; v <= SCHEMA_VERSION; v++) {
    const step = migrations[v];
    if (!step) throw new Error(`Brak migracji do schemaVersion ${v}.`);
    m = { ...step(m), schemaVersion: v };
  }
  return m;
}
