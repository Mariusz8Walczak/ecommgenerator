import type { z } from "zod";
import { manifestSchema, UNKNOWN, type FieldMeta, type Manifest } from "./schema.js";
import { defOf, unwrap } from "./walk.js";
import { formatPath } from "./canonicalize.js";

export interface FieldInfo {
  /** Path pattern, arrays as `[]`, e.g. `catalog.categories[].name`. */
  path: string;
  label: string;
  help?: string;
  level?: FieldMeta["x-level"];
  step?: FieldMeta["x-step"];
  list?: FieldMeta["x-list"];
}

let index: Map<string, FieldInfo> | undefined;

/** Wizard metadata for every field of the schema (FR-001-02), in schema order. */
export function fieldIndex(): Map<string, FieldInfo> {
  if (index) return index;
  const out = new Map<string, FieldInfo>();
  const visit = (schema: z.ZodType, path: string, depth: number) => {
    if (depth > 12) return;
    const { schema: s, meta } = unwrap(schema);
    if (path && meta?.title && !out.has(path)) {
      const info: FieldInfo = { path, label: meta.title };
      if (meta.description) info.help = meta.description;
      if (meta["x-level"]) info.level = meta["x-level"];
      if (meta["x-step"]) info.step = meta["x-step"];
      if (meta["x-list"]) info.list = meta["x-list"];
      out.set(path, info);
    }
    const d = defOf(s);
    if (d.type === "object") for (const [k, child] of Object.entries(d.shape!)) visit(child, path ? `${path}.${k}` : k, depth + 1);
    else if (d.type === "array") visit(d.element!, `${path}[]`, depth + 1);
    else if (d.type === "record") visit(d.valueType!, `${path}.*`, depth + 1);
    else if (d.type === "union") for (const o of d.options!) visit(o, path, depth + 1);
  };
  visit(manifestSchema, "", 0);
  index = out;
  return out;
}

/** Concrete path -> nearest described field (`currentSite.whatWorks[0]` -> `currentSite.whatWorks`). */
export function describePath(path: string): FieldInfo | undefined {
  const idx = fieldIndex();
  let p = path.replace(/\[\d+\]/g, "[]");
  for (;;) {
    const hit = idx.get(p) ?? idx.get(p.replace(/\.[^.[\]]+$/, ".*"));
    if (hit) return hit;
    const next = p.endsWith("[]") ? p.slice(0, -2) : p.includes(".") ? p.slice(0, p.lastIndexOf(".")) : "";
    if (!next || next === p) return undefined;
    p = next;
  }
}

export interface OpenQuestion {
  path: string;
  label: string;
  step: string;
  level: string;
}

/** Every "unknown" value -> open question for the brief and a discovery task (FR-001-03, FR-004-02). */
export function findUnknowns(m: Manifest): OpenQuestion[] {
  const out: OpenQuestion[] = [];
  const seen = new Set<string>();
  const visit = (v: unknown, path: PropertyKey[]) => {
    if (v === UNKNOWN) {
      const p = formatPath(path);
      const info = describePath(p);
      // One question per field: whatWorks: [unknown, unknown] is a single gap.
      const key = info?.path ?? p;
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ path: p.replace(/\[0\]$/, ""), label: info?.label ?? p, step: info?.step ?? "?", level: info?.level ?? "optional" });
      return;
    }
    if (Array.isArray(v)) v.forEach((x, i) => visit(x, [...path, i]));
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) visit(x, [...path, k]);
  };
  visit(m, []);
  return out;
}
