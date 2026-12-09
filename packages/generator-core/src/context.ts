import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { canonicalize, findUnknowns, hashManifest, type Manifest, type OpenQuestion } from "@ecomm/manifest";
import { FACTORY_ROOT, findModule, findPreset, loadRegistry, type Module, type Platform, type Preset, type Registry, type Template } from "@ecomm/registry";
import { applyRecommendation, recommend, selectCompliance, type ComplianceSelection, type Recommendation } from "@ecomm/recommender";
import { brandColorTokens, checkContrast, formatContrastFailures, parseTokenCss, type ContrastFailure } from "./contrast.js";

export class GenerateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GenerateError";
  }
}

export interface GenerateOptions {
  /** Factory checkout used as the source of templates/starters (default: this repo). */
  factoryRoot?: string;
  registry?: Registry;
}

export interface ShopContext {
  factoryRoot: string;
  registry: Registry;
  /** Canonical manifest with recommender decisions applied (what is written to the shop). */
  manifest: Manifest;
  manifestHash: string;
  recommendation: Recommendation;
  platform: Platform;
  template: Template;
  preset: Preset;
  modules: Module[];
  openQuestions: OpenQuestion[];
  /** Compliance profiles and rules for the shop's markets and niche (PRD-014). */
  compliance: ComplianceSelection;
}

/**
 * Contrast failures of a shop's effective colour tokens (FR-015-14): template base.css <- preset tokens.css (when the
 * preset is implemented) <- manifest brand colours. Reads only factory files.
 */
export function contrastFailuresFor(factoryRoot: string, templateId: string, presetId: string | undefined, colors: { primary?: string; accent?: string } | undefined): ContrastFailure[] {
  const read = (path: string) => (existsSync(path) ? readFileSync(path, "utf8") : "");
  const src = join(factoryRoot, "templates", templateId, "src");
  return checkContrast({
    ...parseTokenCss(read(join(src, "tokens", "base.css")), "base"),
    ...(presetId ? parseTokenCss(read(join(src, "presets", presetId, "tokens.css")), "preset") : {}),
    ...brandColorTokens(colors),
  });
}

/** validate -> canonicalize -> recommend (auto) -> resolve (docs/01-architecture.md steps 1-4). */
export function resolveShop(raw: unknown, opts: GenerateOptions = {}): ShopContext {
  const factoryRoot = opts.factoryRoot ?? FACTORY_ROOT;
  const registry = opts.registry ?? loadRegistry(join(factoryRoot, "registry"));
  const input = canonicalize(raw);
  const rec0 = recommend(input, registry);
  if (rec0.unsupported) {
    throw new GenerateError(`Branża „${rec0.unsupported.label}” (${rec0.unsupported.source}): ${rec0.unsupported.reason}. Generowanie przerwane.`);
  }
  const manifest = applyRecommendation(input, rec0);
  // Recommendation recomputed on the decided manifest so docs show exactly what a regeneration would show.
  const recommendation = recommend(manifest, registry);

  if (manifest.platform.choice === "auto") throw new GenerateError("Nie da się wybrać platformy: wszystkie są wykluczone przez reguły. Zobacz `ecomm recommend`.");
  const platform = registry.platforms.find((p) => p.id === manifest.platform.choice);
  if (!platform) throw new GenerateError(`Platforma „${manifest.platform.choice}” nie istnieje w rejestrze.`);

  if (manifest.template.preset === "auto") throw new GenerateError("Nie da się wybrać presetu szablonu. Zobacz `ecomm recommend`.");
  const found = findPreset(registry, manifest.template.preset);
  if (!found) throw new GenerateError(`Preset „${manifest.template.preset}” nie istnieje w registry/templates.`);
  if (manifest.template.choice !== found.template.id) throw new GenerateError(`Preset „${found.preset.id}” należy do szablonu „${found.template.id}”, a manifest wskazuje „${manifest.template.choice}”.`);
  const presetDir = join(factoryRoot, "templates", found.template.id, "src", "presets", found.preset.id);
  if (!existsSync(join(presetDir, "preset.ts")) || !existsSync(join(presetDir, "tokens.css"))) {
    throw new GenerateError(`Preset „${found.preset.id}” jest w rejestrze, ale nie ma jeszcze implementacji w templates/${found.template.id}/src/presets/${found.preset.id}/.`);
  }
  // FR-015-14: template base <- preset <- brand tokens must meet WCAG 2.2 AA contrast for every pair the template renders.
  const contrastFailures = contrastFailuresFor(factoryRoot, found.template.id, found.preset.id, manifest.brand.colors);
  if (contrastFailures.length) throw new GenerateError(formatContrastFailures(contrastFailures, found.preset.id));

  const modules: Module[] = [];
  const problems: string[] = [];
  for (const id of manifest.features) {
    const mod = findModule(registry, id);
    if (!mod) {
      problems.push(`Nieznany moduł „${id}” — brak w registry/modules.`);
      continue;
    }
    if (mod.implementations[platform.id].support === "none") {
      const alternatives = registry.platforms.filter((p) => mod.implementations[p.id].support !== "none").map((p) => p.id);
      problems.push(`Moduł „${mod.label}” nie ma implementacji na ${platform.name}. Platformy z tym modułem: ${alternatives.join(", ") || "brak"}.`);
      continue;
    }
    modules.push(mod);
  }
  if (problems.length) throw new GenerateError(problems.join("\n"));
  const catOrder = (c: string) => registry.moduleCategories.indexOf(c);
  modules.sort((a, b) => catOrder(a.category) - catOrder(b.category) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  return {
    factoryRoot,
    registry,
    manifest,
    manifestHash: hashManifest(manifest),
    recommendation,
    platform,
    template: found.template,
    preset: found.preset,
    modules,
    openQuestions: findUnknowns(manifest),
    compliance: selectCompliance(manifest, registry),
  };
}
