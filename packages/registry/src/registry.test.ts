// @vitest-environment node
import { describe, expect, it } from "vitest";
import { presets as atelierPresets } from "../../../templates/atelier/src/presets/index.js";
import { mockCatalogs } from "../../storefront-kit/src/mock/index.js";
import { checkRegistry, findPreset, loadRegistry, resolveNiche } from "./index.js";

const reg = loadRegistry();
const sorted = (a: readonly string[]) => [...a].sort();

describe("registry", () => {
  it("loads with a dated version and passes cross-reference checks", () => {
    expect(reg.registryVersion).toMatch(/^\d{4}\.\d{1,2}\.\d+$/);
    expect(checkRegistry(reg)).toEqual([]);
    expect(reg.platforms.map((p) => p.id)).toEqual(["medusa", "shopify", "shopware", "woocommerce"]);
  });

  it("mirrors every preset implemented in templates/atelier (ids, family, label, industries, demos)", () => {
    const registryPresets = reg.templates.find((t) => t.id === "atelier")!.presets;
    expect(sorted(registryPresets.map((p) => p.id))).toEqual(sorted(Object.keys(atelierPresets)));
    for (const p of registryPresets) {
      const impl = atelierPresets[p.id]!;
      expect({ id: p.id, family: p.family, label: p.label, niches: sorted(p.niches), demos: p.referenceDemos }).toEqual({
        id: impl.id,
        family: impl.family,
        label: impl.label,
        niches: sorted(impl.industries),
        demos: impl.referenceDemos,
      });
    }
  });

  it("maps every preset to an existing mock catalogue", () => {
    for (const t of reg.templates) for (const p of t.presets) expect(Object.keys(mockCatalogs)).toContain(p.mockCatalog);
  });

  it("every module has fragments for brief, PRD, checklist and tasks on all platforms", () => {
    for (const m of reg.modules) {
      expect(m.requirements.length).toBeGreaterThan(0);
      expect(m.checklist.length).toBeGreaterThan(0);
      expect(m.tasks.length).toBeGreaterThan(0);
      expect(Object.keys(m.implementations).sort()).toEqual(["medusa", "shopify", "shopware", "woocommerce"]);
    }
  });

  it("detects orphan rule targets", () => {
    const broken = structuredClone(reg);
    broken.rules.platform.push({ id: "bad", when: { always: true }, effect: { score: { magento: 1 } }, reason: "x" });
    expect(checkRegistry(broken)).toContain('rules.platform/bad: nieznany cel "magento"');
  });

  it("resolves niches and aliases, including out-of-scope ones", () => {
    expect(resolveNiche(reg, "jewelry")).toMatchObject({ kind: "supported", id: "jewellery" });
    expect(resolveNiche(reg, "hookah")).toMatchObject({ kind: "unsupported", id: "tobacco" });
    expect(resolveNiche(reg, "nope")).toBeUndefined();
    expect(findPreset(reg, "press-juice")?.template.id).toBe("atelier");
  });
});
