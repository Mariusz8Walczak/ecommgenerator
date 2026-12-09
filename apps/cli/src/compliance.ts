import { readFileSync } from "node:fs";
import type { Command } from "commander";
import { parseYaml, validateManifest, ManifestValidationError } from "@ecomm/manifest";
import { checkProducts, DEFAULT_REGISTRY_DIR, loadRegistry, type ComplianceIssue, type ComplianceProduct, type Registry } from "@ecomm/registry";
import { selectCompliance, selectedProfiles } from "@ecomm/recommender";

/**
 * `ecomm compliance-check <catalog>` (PRD-014 FR-014-03): product legal data x active market profiles x rules.
 * Catalogue = JSON/YAML, either `{ products: [{ id, title?, type?, category?, metafields: { compliance, food_info } }] }`
 * or the import sidecar of the Shopify backend (`data/compliance.json`): `{ "<handle>": { type?, compliance?, food_info? } }`.
 */
export function parseCatalog(text: string): ComplianceProduct[] {
  const raw = parseYaml(text) as unknown;
  if (raw === null || typeof raw !== "object") throw new Error("Katalog: oczekiwano obiektu JSON/YAML.");
  const obj = raw as Record<string, unknown>;
  if (Array.isArray(obj["products"])) {
    return (obj["products"] as Record<string, unknown>[]).map((p, i) => {
      const id = String(p["id"] ?? p["handle"] ?? `#${i + 1}`);
      const out: ComplianceProduct = { id, metafields: (p["metafields"] as Record<string, unknown> | undefined) ?? {} };
      if (typeof p["title"] === "string") out.title = p["title"];
      if (typeof p["type"] === "string") out.type = p["type"];
      if (typeof p["category"] === "string") out.category = p["category"];
      return out;
    });
  }
  return Object.keys(obj).map((handle) => {
    const p = (obj[handle] ?? {}) as Record<string, unknown>;
    const out: ComplianceProduct = { id: handle, metafields: { compliance: p["compliance"], food_info: p["food_info"] } };
    if (typeof p["type"] === "string") out.type = p["type"];
    if (typeof p["category"] === "string") out.category = p["category"];
    return out;
  });
}

export interface ComplianceCheckResult {
  profiles: string[];
  categories: string[];
  products: number;
  issues: ComplianceIssue[];
  blocked: string[];
}

export function runComplianceCheck(products: ComplianceProduct[], reg: Registry, scope: { profiles: string[]; categories: string[] }): ComplianceCheckResult {
  const profiles = scope.profiles.map((id) => {
    const p = reg.compliance.profiles.find((x) => x.id === id);
    if (!p) throw new Error(`Nieznany profil zgodności „${id}”. Dostępne: ${reg.compliance.profiles.map((x) => x.id).join(", ")}.`);
    return p;
  });
  const issues = checkProducts(products, profiles, scope.categories);
  const blocked = [...new Set(issues.filter((i) => i.severity === "block").map((i) => i.product))];
  return { profiles: scope.profiles, categories: scope.categories, products: products.length, issues, blocked };
}

export function registerComplianceCheck(program: Command, userPath: (p: string) => string, fail: (e: unknown) => never): void {
  program
    .command("compliance-check")
    .argument("<catalog>", "katalog produktów z danymi zgodności (JSON/YAML)")
    .option("--manifest <file>", "manifest sklepu: profile z market.countries, kategorie z catalog.niche")
    .option("--profiles <ids>", "profile rozdzielone przecinkami, np. us,eu (zamiast --manifest)")
    .option("--categories <ids>", "kategorie zgodności, np. electronics (domyślnie z manifestu)")
    .option("--json", "raport jako JSON")
    .description("braki danych prawnych per produkt × rynek × reguła (exit 1 przy brakach block)")
    .action((file: string, opts: { manifest?: string; profiles?: string; categories?: string; json?: boolean }) => {
      try {
        const reg = loadRegistry(DEFAULT_REGISTRY_DIR);
        let profiles = opts.profiles ? opts.profiles.split(",").map((s) => s.trim()).filter(Boolean) : [];
        let categories = opts.categories ? opts.categories.split(",").map((s) => s.trim()).filter(Boolean) : [];
        if (opts.manifest) {
          const r = validateManifest(parseYaml(readFileSync(userPath(opts.manifest), "utf8")));
          if (!r.ok) throw new ManifestValidationError(r.issues);
          const sel = selectCompliance(r.manifest, reg);
          if (!opts.profiles) profiles = selectedProfiles(sel, reg).map((p) => p.id);
          if (!opts.categories) categories = sel.categories.map((c) => c.id);
        }
        if (!profiles.length) throw new Error("Podaj --manifest albo --profiles (np. --profiles us,eu --categories electronics).");
        if (!categories.length) categories = ["all"];
        const result = runComplianceCheck(parseCatalog(readFileSync(userPath(file), "utf8")), reg, { profiles, categories });
        if (opts.json) console.log(JSON.stringify(result, null, 2));
        else printReport(result, reg.registryVersion);
        if (result.blocked.length) process.exit(1);
      } catch (e) {
        fail(e);
      }
    });
}

function printReport(r: ComplianceCheckResult, registryVersion: string): void {
  console.log(`Zgodność (rejestr ${registryVersion}): profile ${r.profiles.join(", ")}, kategorie ${r.categories.join(", ")}, produktów ${r.products}`);
  if (!r.issues.length) {
    console.log("✔ Brak braków: wszystkie produkty mają wymagane dane dla aktywnych rynków.");
    return;
  }
  let current = "";
  for (const i of r.issues) {
    if (i.product !== current) {
      current = i.product;
      console.log(`\n${current}`);
    }
    console.log(`  ${i.severity === "block" ? "✖ block" : "⚠ warn "}  [${i.profile}] ${i.rule} (${i.legalRef}) — brak: ${i.missing.join(", ")}`);
  }
  const warns = r.issues.filter((i) => i.severity === "warn").length;
  console.log(`\n${r.blocked.length ? `✖ Produkty zablokowane (block): ${r.blocked.length}` : "✔ Brak braków block"} · ostrzeżenia: ${warns}`);
}
