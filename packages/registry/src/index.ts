export * from "./schema.js";
export { loadRegistry, checkRegistry, legalRefsFor, RegistryError, FACTORY_ROOT, DEFAULT_REGISTRY_DIR } from "./load.js";
export * from "./compliance.js";

import type { Module, Preset, Registry, Template } from "./schema.js";

export function findModule(reg: Registry, id: string): Module | undefined {
  return reg.modules.find((m) => m.id === id);
}

export function findPreset(reg: Registry, presetId: string): { template: Template; preset: Preset } | undefined {
  for (const template of reg.templates) {
    const preset = template.presets.find((p) => p.id === presetId);
    if (preset) return { template, preset };
  }
  return undefined;
}

/** Resolves a niche id or alias. */
export function resolveNiche(reg: Registry, niche: string): { kind: "supported" | "unsupported"; id: string; label: string } | undefined {
  for (const n of reg.niches.unsupported) if (n.id === niche || n.aliases.includes(niche)) return { kind: "unsupported", id: n.id, label: n.label };
  for (const n of reg.niches.supported) if (n.id === niche || (n.aliases ?? []).includes(niche)) return { kind: "supported", id: n.id, label: n.label };
  return undefined;
}
