import { z } from "zod";
import type { FieldMeta } from "./schema.js";

/** Minimal view of Zod v4 internals used to walk the schema (no public API covers this). */
interface Def {
  type: string;
  innerType?: z.ZodType;
  element?: z.ZodType;
  shape?: Record<string, z.ZodType>;
  options?: z.ZodType[];
  valueType?: z.ZodType;
  getter?: () => z.ZodType;
}

export function defOf(schema: z.ZodType): Def {
  return (schema as unknown as { _zod: { def: Def } })._zod.def;
}

export function metaOf(schema: z.ZodType): Partial<FieldMeta> | undefined {
  return z.globalRegistry.get(schema) as Partial<FieldMeta> | undefined;
}

/** Strips optional/default/lazy wrappers, collecting the first metadata found on the way. */
export function unwrap(schema: z.ZodType): { schema: z.ZodType; meta: Partial<FieldMeta> | undefined } {
  let s = schema;
  let meta = metaOf(s);
  for (;;) {
    const d = defOf(s);
    if ((d.type === "optional" || d.type === "default" || d.type === "nullable" || d.type === "prefault") && d.innerType) s = d.innerType;
    else if (d.type === "lazy" && d.getter) s = d.getter();
    else break;
    meta ??= metaOf(s);
  }
  return { schema: s, meta };
}

/** Byte-wise (code unit) comparison - never locale dependent. */
export function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** JSON with recursively sorted object keys and no whitespace (FR-001-06). */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    if (typeof value === "number" && !Number.isFinite(value)) throw new Error("Non-finite number in manifest");
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort(compareStrings);
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(",")}}`;
}

/** Deterministic order for `set` items: strings/numbers natively, everything else by canonical JSON. */
export function compareItems(a: unknown, b: unknown): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  if (typeof a === "string" && typeof b === "string") return compareStrings(a, b);
  return compareStrings(stableStringify(a), stableStringify(b));
}
