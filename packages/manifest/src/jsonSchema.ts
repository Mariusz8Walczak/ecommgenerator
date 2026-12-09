import { z } from "zod";
import { manifestSchema } from "./schema.js";
import { stableStringify } from "./walk.js";

/** JSON Schema of the manifest *input* (FR-001-09), deterministic text with LF and trailing newline. */
export function manifestJsonSchema(): Record<string, unknown> {
  const schema = z.toJSONSchema(manifestSchema, { io: "input", target: "draft-2020-12", unrepresentable: "any" }) as Record<string, unknown>;
  return { ...schema, $id: "https://ecommgenerator.local/manifest.schema.json" };
}

export function manifestJsonSchemaText(): string {
  // Round-trip through stableStringify so key order never depends on Zod internals.
  return `${JSON.stringify(JSON.parse(stableStringify(manifestJsonSchema())), null, 2)}\n`;
}
