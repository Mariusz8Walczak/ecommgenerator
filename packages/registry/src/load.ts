import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";
import type { z } from "zod";
import {
  moduleSchema,
  nichesSchema,
  platformSchema,
  registryMetaSchema,
  ruleFileSchema,
  templateSchema,
  type Registry,
  type Rule,
} from "./schema.js";
import {
  checkCompliance,
  complianceCategoriesSchema,
  complianceProfileMetaSchema,
  complianceRuleFileSchema,
  parseLegalRefs,
  type ComplianceProfile,
  type ComplianceRegistry,
} from "./compliance.js";

/** Root of the factory repo (this file lives in packages/registry/src). */
export const FACTORY_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
export const DEFAULT_REGISTRY_DIR = join(FACTORY_ROOT, "registry");

export class RegistryError extends Error {
  constructor(public readonly problems: string[]) {
    super(`Rejestr jest niepoprawny:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
    this.name = "RegistryError";
  }
}

const byCodeUnit = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

const stripBom = (t: string): string => (t.charCodeAt(0) === 0xfeff ? t.slice(1) : t);

function readYaml(file: string): unknown {
  const doc = YAML.parseDocument(stripBom(readFileSync(file, "utf8")), { schema: "core", uniqueKeys: true });
  if (doc.errors.length) throw new RegistryError(doc.errors.map((e) => `${file}: ${e.message.split("\n")[0]}`));
  return doc.toJS({ maxAliasCount: 0 });
}

function yamlFiles(dir: string): string[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith(".yaml"))
    .sort(byCodeUnit)
    .map((f) => join(dir, f));
}

function parseWith<S extends z.ZodType>(schema: S, file: string, problems: string[]): z.output<S> | undefined {
  const r = schema.safeParse(readYaml(file));
  if (r.success) return r.data;
  for (const i of r.error.issues) problems.push(`${file.slice(FACTORY_ROOT.length + 1).split("\\").join("/")}: ${i.path.join(".")}: ${i.message}`);
  return undefined;
}

/** Loads and schema-validates registry/ (sorted file iteration). Cross-reference checks: checkRegistry(). */
export function loadRegistry(dir: string = DEFAULT_REGISTRY_DIR): Registry {
  const problems: string[] = [];
  const meta = parseWith(registryMetaSchema, join(dir, "registry.yaml"), problems);
  const niches = parseWith(nichesSchema, join(dir, "niches.yaml"), problems);
  const platforms = yamlFiles(join(dir, "platforms")).map((f) => parseWith(platformSchema, f, problems));
  const templates = yamlFiles(join(dir, "templates")).map((f) => parseWith(templateSchema, f, problems));
  const modules = yamlFiles(join(dir, "modules")).map((f) => parseWith(moduleSchema, f, problems));
  const rules: { platform: Rule[]; preset: Rule[] } = { platform: [], preset: [] };
  for (const f of yamlFiles(join(dir, "rules"))) {
    const rf = parseWith(ruleFileSchema, f, problems);
    if (rf) rules[rf.target].push(...rf.rules);
  }
  const compliance = loadCompliance(join(dir, "compliance"), problems);
  if (problems.length || !meta || !niches) throw new RegistryError(problems);
  const reg: Registry = {
    registryVersion: meta.registryVersion,
    moduleCategories: meta.moduleCategories,
    niches,
    platforms: platforms.filter((p) => p !== undefined).sort((a, b) => byCodeUnit(a.id, b.id)),
    templates: templates.filter((t) => t !== undefined).sort((a, b) => byCodeUnit(a.id, b.id)),
    modules: modules.filter((m) => m !== undefined).sort((a, b) => byCodeUnit(a.id, b.id)),
    rules,
    compliance,
  };
  const issues = checkRegistry(reg, legalRefsFor(dir));
  if (issues.length) throw new RegistryError(issues);
  return reg;
}

/**
 * registry/compliance/categories.yaml + one directory per profile: profile.yaml (market meta) and rule files
 * (`category` + `rules`). Sorted iteration; rules ordered by category order, then id (FR-014-01).
 */
function loadCompliance(dir: string, problems: string[]): ComplianceRegistry {
  if (!existsSync(dir)) return { categories: [], profiles: [] };
  const cats = parseWith(complianceCategoriesSchema, join(dir, "categories.yaml"), problems);
  const categories = cats?.categories ?? [];
  const order = (c: string) => {
    const i = categories.findIndex((x) => x.id === c);
    return i < 0 ? categories.length : i;
  };
  const profiles: ComplianceProfile[] = [];
  const subdirs = readdirSync(dir)
    .filter((d) => statSync(join(dir, d)).isDirectory())
    .sort(byCodeUnit);
  for (const sub of subdirs) {
    const meta = parseWith(complianceProfileMetaSchema, join(dir, sub, "profile.yaml"), problems);
    if (!meta) continue;
    if (meta.id !== sub) problems.push(`compliance/${sub}/profile.yaml: id "${meta.id}" musi być równe nazwie katalogu`);
    const rules: ComplianceProfile["rules"] = [];
    for (const f of yamlFiles(join(dir, sub)).filter((f) => !f.endsWith("profile.yaml"))) {
      const rf = parseWith(complianceRuleFileSchema, f, problems);
      if (rf) rules.push(...rf.rules.map((r) => ({ ...r, category: rf.category })));
    }
    rules.sort((a, b) => order(a.category) - order(b.category) || byCodeUnit(a.id, b.id));
    profiles.push({ ...meta, countries: [...meta.countries].sort(byCodeUnit), rules });
  }
  return { categories, profiles };
}

/** Legal reference ids from docs/reference/compliance-us-eu.md next to the registry; undefined when absent. */
export function legalRefsFor(registryDir: string): Set<string> | undefined {
  const doc = join(registryDir, "..", "docs", "reference", "compliance-us-eu.md");
  return existsSync(doc) ? parseLegalRefs(readFileSync(doc, "utf8")) : undefined;
}

/** FR-002-04: no orphan references, unique ids, fragments present, file name = id. FR-014-01: compliance profiles. */
export function checkRegistry(reg: Registry, legalRefs?: Set<string>): string[] {
  const problems: string[] = [];
  const dup = (kind: string, ids: string[]) => {
    const seen = new Set<string>();
    for (const i of ids) {
      if (seen.has(i)) problems.push(`${kind}: zduplikowane id "${i}"`);
      seen.add(i);
    }
  };
  const platformIds = new Set(reg.platforms.map((p) => p.id));
  const presetIds = new Set(reg.templates.flatMap((t) => t.presets.map((p) => p.id)));
  const nicheIds = new Set(reg.niches.supported.map((n) => n.id));
  dup("platforms", reg.platforms.map((p) => p.id));
  dup("modules", reg.modules.map((m) => m.id));
  dup("presets", [...reg.templates.flatMap((t) => t.presets.map((p) => p.id))]);
  dup("rules.platform", reg.rules.platform.map((r) => r.id));
  dup("rules.preset", reg.rules.preset.map((r) => r.id));
  dup("niches", [...reg.niches.supported.flatMap((n) => [n.id, ...(n.aliases ?? [])]), ...reg.niches.unsupported.flatMap((n) => [n.id, ...n.aliases])]);

  for (const t of reg.templates) {
    if (!t.presets.some((p) => p.id === t.defaultPreset)) problems.push(`templates/${t.id}: defaultPreset "${t.defaultPreset}" nie istnieje`);
    for (const p of t.presets) for (const n of p.niches) if (!nicheIds.has(n)) problems.push(`templates/${t.id}/${p.id}: nisza "${n}" spoza registry/niches.yaml`);
  }
  for (const m of reg.modules) {
    if (!reg.moduleCategories.includes(m.category)) problems.push(`modules/${m.id}: kategoria "${m.category}" spoza moduleCategories`);
    if (m.id.split(".")[0] !== m.category) problems.push(`modules/${m.id}: prefiks id musi być równy kategorii`);
  }
  const checkTargets = (kind: string, rules: Rule[], known: Set<string>) => {
    for (const r of rules) {
      for (const t of [...Object.keys(r.effect.score ?? {}), ...(r.effect.exclude ?? [])]) {
        if (!known.has(t)) problems.push(`rules.${kind}/${r.id}: nieznany cel "${t}"`);
      }
    }
  };
  checkTargets("platform", reg.rules.platform, platformIds);
  checkTargets("preset", reg.rules.preset, presetIds);
  problems.push(...checkCompliance(reg.compliance, nicheIds, legalRefs));
  return problems;
}
