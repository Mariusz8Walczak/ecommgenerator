import type { ComplianceSelection } from "@ecomm/recommender";
import type { ShopContext } from "./context.js";
import { primaryMarket, tsHeader } from "./storefront.js";

/**
 * Compliance outputs of a shop (PRD-014): the storefront's per-market profile table and the backend import gate
 * config. Both derive only from the compliance selection (manifest + registry) - deterministic.
 */

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** storefront/app/lib/compliance.config.ts - which compliance sections each market shows (FR-014-05/06/07). */
export function complianceConfigTs(ctx: ShopContext): string {
  const sel = ctx.compliance;
  const profiles: Record<string, unknown> = {};
  for (const p of sel.profiles) {
    profiles[p.id] = {
      profile: p.id,
      label: p.label,
      priceDisplay: p.priceDisplay,
      rules: sel.rules
        .filter((r) => r.profile === p.id && r.implementation !== "planned")
        .map((r) => ({ id: r.id, scope: r.scope, component: r.component, severity: r.severity, legalRef: r.legalRef })),
    };
  }
  const countries: Record<string, string> = {};
  for (const p of sel.profiles) for (const c of p.countries) countries[c] = p.id;
  const sortedCountries = Object.fromEntries(Object.keys(countries).sort(cmp).map((k) => [k, countries[k]!]));
  const primary = countries[primaryMarket(ctx.manifest).country];
  return `${tsHeader()}
import type { MarketCompliance } from "@ecomm/storefront-kit";

/** Compliance profile of each market (registry/compliance ${sel.registryVersion}, PRD-014). Not legal advice. */
export const complianceProfiles: Record<string, MarketCompliance> = ${JSON.stringify(profiles, null, 2)};

/** Selling country -> profile id (manifest market.countries). */
export const complianceCountries: Record<string, string> = ${JSON.stringify(sortedCountries, null, 2)};

/** Profile of a market country, undefined when the factory has no profile for it. */
export function complianceFor(country: string): MarketCompliance | undefined {
  const id = complianceCountries[country.toUpperCase()];
  return id ? complianceProfiles[id] : undefined;
}

/** Profile of the shop's primary market (shop.config locale). */
export const activeCompliance: MarketCompliance | undefined = ${primary ? `complianceProfiles[${JSON.stringify(primary)}]` : "undefined"};
`;
}

/** backend/config/compliance.json - product rules the import gate applies (FR-014-04). */
export function backendComplianceConfig(sel: ComplianceSelection): Record<string, unknown> {
  return {
    registryVersion: sel.registryVersion,
    categories: sel.categories.map((c) => c.id),
    profiles: sel.profiles.map((p) => ({
      id: p.id,
      label: p.label,
      countries: p.countries,
      rules: sel.rules
        .filter((r) => r.profile === p.id && r.scope === "product")
        .map((r) => {
          const out: Record<string, unknown> = { id: r.id, category: r.category, severity: r.severity, legalRef: r.legalRef, component: r.component, fields: r.fields };
          if (r.allowEmpty) out["allowEmpty"] = r.allowEmpty;
          if (r.productTypes) out["productTypes"] = r.productTypes;
          if (r.exceptProductTypes) out["exceptProductTypes"] = r.exceptProductTypes;
          if (r.when) out["when"] = r.when;
          return out;
        }),
    })),
  };
}
