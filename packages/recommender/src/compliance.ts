import type { Manifest } from "@ecomm/manifest";
import { resolveNiche, type ComplianceProfile, type ComplianceRule, type Registry } from "@ecomm/registry";

/**
 * Compliance profile selection (FR-014-02, ADR-010): profiles from `market.countries`, product categories from
 * `catalog.niche`. Rules, not opinion: every selected profile/category carries the reason it was selected.
 * Pure: manifest + registry -> selection. No new manifest field.
 */
export interface ComplianceSelection {
  registryVersion: string;
  profiles: { id: string; label: string; countries: string[]; priceDisplay: ComplianceProfile["priceDisplay"]; reason: string }[];
  categories: { id: string; label: string; reason: string }[];
  /** Selected profile rules for the selected categories, in profile order, then registry rule order. */
  rules: (ComplianceRule & { category: string; profile: string })[];
  /** Selling countries no profile covers (visible as an open point in the brief). */
  uncoveredCountries: string[];
}

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function selectCompliance(m: Manifest, reg: Registry): ComplianceSelection {
  const countries = [...m.market.countries].map((c) => c.toUpperCase()).sort(cmp);
  const profiles: ComplianceSelection["profiles"] = [];
  const covered = new Set<string>();
  for (const p of reg.compliance.profiles) {
    const hit = countries.filter((c) => p.countries.includes(c));
    if (!hit.length) continue;
    for (const c of hit) covered.add(c);
    profiles.push({ id: p.id, label: p.label, countries: hit, priceDisplay: p.priceDisplay, reason: `market.countries ∋ ${hit.join(", ")} → profil „${p.label}” (${p.id}).` });
  }

  const resolved = m.catalog.niche === "unknown" ? undefined : resolveNiche(reg, m.catalog.niche);
  const nicheId = resolved?.kind === "supported" ? resolved.id : undefined;
  const categories: ComplianceSelection["categories"] = [];
  for (const c of reg.compliance.categories) {
    if (c.id === "all") categories.push({ id: c.id, label: c.label, reason: "Obowiązuje każdy sklep na rynku profilu." });
    else if (nicheId && c.niches.includes(nicheId)) categories.push({ id: c.id, label: c.label, reason: `catalog.niche = ${nicheId} → kategoria „${c.label}” (${c.id}).` });
  }

  const catIds = new Set(categories.map((c) => c.id));
  const rules: ComplianceSelection["rules"] = [];
  for (const sel of profiles) {
    const p = reg.compliance.profiles.find((x) => x.id === sel.id)!;
    for (const r of p.rules) if (catIds.has(r.category)) rules.push({ ...r, profile: p.id });
  }
  return { registryVersion: reg.registryVersion, profiles, categories, rules, uncoveredCountries: countries.filter((c) => !covered.has(c)) };
}

/** Selected profiles as registry objects (for checking product data). */
export function selectedProfiles(sel: ComplianceSelection, reg: Registry): ComplianceProfile[] {
  return sel.profiles.map((p) => reg.compliance.profiles.find((x) => x.id === p.id)!);
}
