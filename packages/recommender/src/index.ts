import { canonicalize, type Manifest } from "@ecomm/manifest";
import { findModule, resolveNiche, type Condition, type PlatformId, type Registry, type Rule } from "@ecomm/registry";

/**
 * Rule-based recommender (ADR-005, PRD-002). Pure functions: manifest + registry -> ranking with reasons.
 * Ties are broken by id (code-unit order). No clock, randomness, env or network.
 */
export const RECOMMENDER_VERSION = "0.1.0";
export const DECIDED_BY = `recommender@${RECOMMENDER_VERSION}`;

/** User decision 2026-12-08: regulated industries are out of the factory's scope. */
export const UNSUPPORTED_REASON = "poza zakresem fabryki — wymaga analizy prawnej";

export interface MatchedRule {
  id: string;
  delta: number;
  exclude: boolean;
  reason: string;
}

export interface RankingEntry {
  id: string;
  score: number;
  excluded: boolean;
  matchedRules: MatchedRule[];
}

export interface PresetRankingEntry extends RankingEntry {
  template: string;
  label: string;
}

export interface Unsupported {
  niche: string;
  label: string;
  source: "catalog.niche" | "legal.regulatedProducts";
  reason: string;
}

export interface Recommendation {
  recommenderVersion: string;
  registryVersion: string;
  niche: { input: string; resolved: string | null; label: string | null };
  unsupported: Unsupported | null;
  unknownFeatures: string[];
  warnings: string[];
  platforms: RankingEntry[];
  presets: PresetRankingEntry[];
  /** Effective decision: user's choice from the manifest, otherwise the top non-excluded entry. */
  platform: { id: PlatformId | null; decidedBy: string; rationale: string[] };
  preset: { template: string | null; id: string | null; decidedBy: string; rationale: string[] };
}

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function getPath(obj: unknown, path: string): unknown {
  let cur: unknown = obj;
  for (const seg of path.split(".")) {
    if (cur === null || typeof cur !== "object" || Array.isArray(cur)) return undefined;
    cur = (cur as Record<string, unknown>)[seg];
  }
  return cur;
}

export function evaluate(cond: Condition, m: unknown): boolean {
  if ("always" in cond) return true;
  if ("all" in cond) return cond.all.every((c) => evaluate(c, m));
  if ("any" in cond) return cond.any.some((c) => evaluate(c, m));
  if ("not" in cond) return !evaluate(cond.not, m);
  const v = getPath(m, cond.path);
  const list = Array.isArray(cond.value) ? (cond.value as unknown[]) : [];
  switch (cond.op) {
    case "eq":
      return v === cond.value;
    case "ne":
      return v !== cond.value;
    case "in":
      return list.includes(v);
    case "notIn":
      return !list.includes(v);
    case "contains":
      return Array.isArray(v) && v.includes(cond.value);
    case "notContains":
      return !Array.isArray(v) || !v.includes(cond.value);
    case "containsAny":
      return Array.isArray(v) && v.some((x) => list.includes(x));
    case "sizeGte":
      return Array.isArray(v) && v.length >= Number(cond.value);
    case "exists":
      return v !== undefined && v !== "unknown";
  }
}

function applyRules(rules: Rule[], m: Manifest, ids: string[]): Map<string, MatchedRule[]> {
  const out = new Map<string, MatchedRule[]>(ids.map((id) => [id, []]));
  for (const rule of rules) {
    if (!evaluate(rule.when, m)) continue;
    for (const id of ids) {
      const delta = rule.effect.score?.[id];
      const exclude = rule.effect.exclude?.includes(id) ?? false;
      if (delta === undefined && !exclude) continue;
      out.get(id)!.push({ id: rule.id, delta: delta ?? 0, exclude, reason: rule.reason });
    }
  }
  return out;
}

function toRanking<T extends RankingEntry>(entries: T[]): T[] {
  return entries.sort((a, b) => Number(a.excluded) - Number(b.excluded) || b.score - a.score || cmp(a.id, b.id));
}

function entry(id: string, matched: MatchedRule[]): RankingEntry {
  return { id, score: matched.reduce((s, r) => s + r.delta, 0), excluded: matched.some((r) => r.exclude), matchedRules: matched };
}

const SUPPORT_LABEL: Record<string, string> = { custom: "wymaga własnej implementacji", none: "niedostępny" };

export function recommendPlatforms(m: Manifest, reg: Registry): { ranking: RankingEntry[]; unknownFeatures: string[] } {
  const ids = reg.platforms.map((p) => p.id);
  const matched = applyRules(reg.rules.platform, m, ids);
  const unknownFeatures: string[] = [];
  for (const featureId of m.features) {
    const mod = findModule(reg, featureId);
    if (!mod) {
      unknownFeatures.push(featureId);
      continue;
    }
    for (const pid of ids) {
      const impl = mod.implementations[pid];
      if (impl.support === "none") {
        matched.get(pid)!.push({ id: `module:${mod.id}:none`, delta: 0, exclude: true, reason: `Brak modułu „${mod.label}” na tej platformie.` });
      } else if (impl.support === "custom") {
        matched.get(pid)!.push({ id: `module:${mod.id}:custom`, delta: -1, exclude: false, reason: `Moduł „${mod.label}” ${SUPPORT_LABEL.custom}${impl.note ? `: ${impl.note}` : "."}` });
      }
    }
  }
  return { ranking: toRanking(ids.map((id) => entry(id, matched.get(id)!))), unknownFeatures };
}

export function recommendPresets(m: Manifest, reg: Registry, platformId: PlatformId | null): PresetRankingEntry[] {
  const resolved = m.catalog.niche === "unknown" ? undefined : resolveNiche(reg, m.catalog.niche);
  const nicheId = resolved?.kind === "supported" ? resolved.id : undefined;
  const all = reg.templates.flatMap((t) => t.presets.map((p) => ({ template: t, preset: p })));
  const matched = applyRules(reg.rules.preset, m, all.map((x) => x.preset.id));
  const anyNicheMatch = nicheId !== undefined && all.some((x) => x.preset.niches.includes(nicheId));
  const platform = platformId ? reg.platforms.find((p) => p.id === platformId) : undefined;
  const entries = all.map(({ template, preset }) => {
    const rules: MatchedRule[] = [];
    if (nicheId && preset.niches.includes(nicheId)) rules.push({ id: "niche-match", delta: 10, exclude: false, reason: `Branża „${resolved!.label}” pasuje do presetu.` });
    if (!anyNicheMatch && template.defaultPreset === preset.id) rules.push({ id: "default-preset", delta: 1, exclude: false, reason: "Preset bazowy szablonu — branża nieznana lub bez dedykowanego presetu." });
    rules.push(...matched.get(preset.id)!);
    if (platform) {
      for (const cap of preset.requiredCapabilities) {
        if (!platform.capabilities.includes(cap)) rules.push({ id: `capability:${cap}`, delta: 0, exclude: true, reason: `Platforma ${platform.name} nie ma wymaganej funkcji „${cap}”.` });
      }
    }
    return { ...entry(preset.id, rules), template: template.id, label: preset.label };
  });
  return toRanking(entries);
}

function findUnsupported(m: Manifest, reg: Registry): Unsupported | null {
  if (m.catalog.niche !== "unknown") {
    const n = resolveNiche(reg, m.catalog.niche);
    if (n?.kind === "unsupported") return { niche: n.id, label: n.label, source: "catalog.niche", reason: UNSUPPORTED_REASON };
  }
  for (const p of m.legal.regulatedProducts ?? []) {
    const n = resolveNiche(reg, p);
    if (n?.kind === "unsupported") return { niche: n.id, label: n.label, source: "legal.regulatedProducts", reason: UNSUPPORTED_REASON };
  }
  return null;
}

/** Full recommendation: platform ranking, preset ranking and the effective decisions. */
export function recommend(m: Manifest, reg: Registry): Recommendation {
  const warnings: string[] = [];
  const { ranking: platforms, unknownFeatures } = recommendPlatforms(m, reg);
  for (const f of unknownFeatures) warnings.push(`Nieznany moduł „${f}” — brak w registry/modules.`);

  let platform: Recommendation["platform"];
  if (m.platform.choice !== "auto") {
    const chosen = platforms.find((p) => p.id === m.platform.choice);
    if (chosen?.excluded) warnings.push(`Wybrana platforma „${chosen.id}” jest wykluczona przez reguły: ${chosen.matchedRules.filter((r) => r.exclude).map((r) => r.id).join(", ")}.`);
    platform = { id: m.platform.choice, decidedBy: m.platform.decidedBy ?? "user", rationale: m.platform.rationale ?? [] };
  } else {
    const top = platforms.find((p) => !p.excluded);
    platform = { id: (top?.id as PlatformId | undefined) ?? null, decidedBy: DECIDED_BY, rationale: top ? top.matchedRules.map((r) => r.id).sort(cmp) : [] };
    if (!top) warnings.push("Wszystkie platformy są wykluczone — zmień ograniczenia albo moduły.");
  }

  const presets = recommendPresets(m, reg, platform.id);
  let preset: Recommendation["preset"];
  if (m.template.preset !== "auto") {
    const chosen = presets.find((p) => p.id === m.template.preset);
    if (!chosen) warnings.push(`Preset „${m.template.preset}” nie istnieje w rejestrze szablonów.`);
    preset = { template: chosen?.template ?? (m.template.choice === "auto" ? null : m.template.choice), id: m.template.preset, decidedBy: m.template.decidedBy ?? "user", rationale: m.template.rationale ?? [] };
  } else {
    const top = presets.find((p) => !p.excluded);
    preset = { template: top?.template ?? null, id: top?.id ?? null, decidedBy: DECIDED_BY, rationale: top ? top.matchedRules.map((r) => r.id).sort(cmp) : [] };
  }

  const resolved = m.catalog.niche === "unknown" ? undefined : resolveNiche(reg, m.catalog.niche);
  if (m.catalog.niche !== "unknown" && !resolved) warnings.push(`Nisza „${m.catalog.niche}” nie występuje w registry/niches.yaml — dopasowanie presetu tylko regułami ogólnymi.`);

  return {
    recommenderVersion: RECOMMENDER_VERSION,
    registryVersion: reg.registryVersion,
    niche: { input: m.catalog.niche, resolved: resolved?.id ?? null, label: resolved?.label ?? null },
    unsupported: findUnsupported(m, reg),
    unknownFeatures,
    warnings,
    platforms,
    presets,
    platform,
    preset,
  };
}

/**
 * Writes `auto` decisions into the manifest with decidedBy + rationale (docs/01-architecture.md step 3).
 * After this the decision is input, not computation. Returns a canonical manifest.
 */
export function applyRecommendation(m: Manifest, rec: Recommendation): Manifest {
  const next = structuredClone(m);
  if (next.platform.choice === "auto" && rec.platform.id) {
    next.platform.choice = rec.platform.id;
    next.platform.decidedBy = rec.platform.decidedBy;
    next.platform.rationale = rec.platform.rationale;
  }
  if (next.template.preset === "auto" && rec.preset.id && rec.preset.template) {
    next.template.choice = rec.preset.template as Manifest["template"]["choice"];
    next.template.preset = rec.preset.id;
    next.template.decidedBy = rec.preset.decidedBy;
    next.template.rationale = rec.preset.rationale;
  } else if (next.template.choice === "auto" && rec.preset.template) {
    next.template.choice = rec.preset.template as Manifest["template"]["choice"];
  }
  return canonicalize(next);
}

export { selectCompliance, selectedProfiles, type ComplianceSelection } from "./compliance.js";
