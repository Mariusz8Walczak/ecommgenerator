import { createHash } from "node:crypto";
import { z } from "zod";
import { manifestSchema, SCHEMA_VERSION, type Manifest } from "./schema.js";
import { compareItems, compareStrings, defOf, stableStringify, unwrap } from "./walk.js";
import { migrate } from "./migrations/index.js";

export class ManifestValidationError extends Error {
  constructor(public readonly issues: ManifestIssue[]) {
    super(`Manifest jest niepoprawny:\n${issues.map((i) => `  - ${i.path || "(korzeń)"}: ${i.message}`).join("\n")}`);
    this.name = "ManifestValidationError";
  }
}

export interface ManifestIssue {
  path: string;
  message: string;
}

/** `catalog.variants[0].attribute` (FR-001-10). */
export function formatPath(path: readonly PropertyKey[]): string {
  let out = "";
  for (const seg of path) {
    if (typeof seg === "number") out += `[${seg}]`;
    else out += out ? `.${String(seg)}` : String(seg);
  }
  return out;
}

function polishIssues(error: z.ZodError): ManifestIssue[] {
  const out: ManifestIssue[] = [];
  const visit = (issues: z.core.$ZodIssue[], prefix: PropertyKey[]) => {
    for (const issue of issues) {
      const path = [...prefix, ...issue.path];
      if (issue.code === "invalid_union" && issue.errors.length > 0) {
        // Report the branch that got furthest (most specific) instead of a generic "invalid input".
        const best = [...issue.errors].sort((a, b) => depth(b) - depth(a))[0]!;
        const usefulBranch = best.some((i) => i.code !== "invalid_value" && i.code !== "invalid_type");
        if (usefulBranch) {
          visit(best, path);
          continue;
        }
        const allowed = issue.errors.flat().map((i) => (i.code === "invalid_value" ? i.values.map(String).join(" | ") : i.code === "invalid_type" ? i.expected : "")).filter(Boolean);
        out.push({ path: formatPath(path), message: `Niepoprawna wartość. Dozwolone: ${[...new Set(allowed)].join(" | ")}` });
        continue;
      }
      out.push({ path: formatPath(path), message: issue.message });
    }
  };
  visit(error.issues, []);
  return out;
}

function depth(issues: z.core.$ZodIssue[]): number {
  return Math.max(0, ...issues.map((i) => i.path.length));
}

let localeSet = false;
function ensurePolishMessages(): void {
  if (localeSet) return;
  z.config(z.locales.pl());
  localeSet = true;
}

/** Trim + Unicode NFC every string so visually equal input gives equal bytes. */
function normalizeStrings(value: unknown): unknown {
  if (typeof value === "string") return value.normalize("NFC").trim();
  if (Array.isArray(value)) return value.map(normalizeStrings);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k.normalize("NFC").trim()] = normalizeStrings(v);
    return out;
  }
  return value;
}

const SECRET_LIKE = /^[A-Za-z0-9+/=_-]{24,}$/;

/** FR-001-07: values that look like keys/tokens in access, integrations and infra.accounts are rejected. */
function findSecretLikeValues(m: Record<string, unknown>): ManifestIssue[] {
  const issues: ManifestIssue[] = [];
  const scan = (v: unknown, path: PropertyKey[]) => {
    if (typeof v === "string") {
      if (SECRET_LIKE.test(v) && /\d/.test(v) && /[A-Za-z]/.test(v)) issues.push({ path: formatPath(path), message: "Wartość wygląda na sekret (klucz/token). W manifeście trzymaj tylko { secretRef: NAZWA_SEKRETU }." });
      return;
    }
    if (Array.isArray(v)) v.forEach((x, i) => scan(x, [...path, i]));
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) if (k !== "secretRef") scan(x, [...path, k]);
  };
  const cs = m["currentSite"] as Record<string, unknown> | undefined;
  if (cs?.["access"]) scan(cs["access"], ["currentSite", "access"]);
  if (m["integrations"]) scan(m["integrations"], ["integrations"]);
  const infra = m["infra"] as Record<string, unknown> | undefined;
  if (infra?.["accounts"]) scan(infra["accounts"], ["infra", "accounts"]);
  return issues;
}

/**
 * Walks the parsed value alongside the schema: rebuilds objects in schema key order, sorts and
 * dedupes `set` lists, sorts record keys, applies `x-case` normalization.
 */
function canonWalk(schema: z.ZodType, value: unknown): unknown {
  const { schema: s, meta } = unwrap(schema);
  const d = defOf(s);
  if (value === undefined) return undefined;
  switch (d.type) {
    case "string": {
      const str = value as string;
      return meta?.["x-case"] === "upper" ? str.toUpperCase() : meta?.["x-case"] === "lower" ? str.toLowerCase() : str;
    }
    case "union": {
      const opt = d.options!.find((o) => o.safeParse(value).success);
      if (!opt) return value;
      const inner = canonWalk(opt, value);
      // x-case on the union wrapper (e.g. a slug that may be "unknown") still applies to the string branch.
      if (typeof inner === "string" && inner !== "unknown") {
        return meta?.["x-case"] === "upper" ? inner.toUpperCase() : meta?.["x-case"] === "lower" ? inner.toLowerCase() : inner;
      }
      return inner;
    }
    case "object": {
      const obj = value as Record<string, unknown>;
      const out: Record<string, unknown> = {};
      for (const [k, child] of Object.entries(d.shape!)) {
        const v = canonWalk(child, obj[k]);
        if (v !== undefined) out[k] = v;
      }
      return out;
    }
    case "record": {
      const obj = value as Record<string, unknown>;
      const out: Record<string, unknown> = {};
      for (const k of Object.keys(obj).sort(compareStrings)) out[k] = canonWalk(d.valueType!, obj[k]);
      return out;
    }
    case "array": {
      const items = (value as unknown[]).map((x) => canonWalk(d.element!, x));
      if (meta?.["x-list"] !== "set") return items;
      const seen = new Set<string>();
      const unique = items.filter((x) => {
        const key = stableStringify(x);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      return unique.sort(compareItems);
    }
    default:
      return value;
  }
}

/** Defaults that depend on other fields (kept here, not in the generator, so they are visible in the saved manifest). */
function applyDerivedDefaults(m: Manifest): Manifest {
  if (m.platform.choice !== "auto" && !m.platform.decidedBy) m.platform.decidedBy = "user";
  if (m.template.choice !== "auto" && m.template.preset !== "auto" && !m.template.decidedBy) m.template.decidedBy = "user";
  if (!m.delivery.taskManager) m.delivery.taskManager = { projectSlug: m.project.slug };
  return m;
}

export type ValidationResult = { ok: true; manifest: Manifest } | { ok: false; issues: ManifestIssue[] };

/** Validate + canonicalize. Pure: no clock, network or env (NFR-001-01). */
export function validateManifest(raw: unknown): ValidationResult {
  ensurePolishMessages();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, issues: [{ path: "", message: "Manifest musi być obiektem YAML." }] };
  let input = normalizeStrings(raw) as Record<string, unknown>;
  const version = input["schemaVersion"];
  if (typeof version !== "number") return { ok: false, issues: [{ path: "schemaVersion", message: `Brak schemaVersion (aktualna: ${SCHEMA_VERSION}).` }] };
  try {
    input = migrate(input, version);
  } catch (e) {
    return { ok: false, issues: [{ path: "schemaVersion", message: (e as Error).message }] };
  }
  const parsed = manifestSchema.safeParse(input);
  if (!parsed.success) return { ok: false, issues: polishIssues(parsed.error) };
  const secrets = findSecretLikeValues(parsed.data as unknown as Record<string, unknown>);
  if (secrets.length) return { ok: false, issues: secrets };
  // Derived defaults first, then the walk rebuilds every object in schema key order.
  const canonical = canonWalk(manifestSchema, applyDerivedDefaults(parsed.data)) as Manifest;
  return { ok: true, manifest: canonical };
}

/** canonicalize(canonicalize(m)) == canonicalize(m) (FR-001-05). Throws ManifestValidationError. */
export function canonicalize(raw: unknown): Manifest {
  const r = validateManifest(raw);
  if (!r.ok) throw new ManifestValidationError(r.issues);
  return r.manifest;
}

/** SHA-256 of canonical JSON (sorted keys, no whitespace) (FR-001-06). */
export function hashManifest(m: Manifest): string {
  return createHash("sha256").update(stableStringify(m), "utf8").digest("hex");
}
