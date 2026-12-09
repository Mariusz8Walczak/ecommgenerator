import { circuitSpec } from "./circuit-spec/preset.js";
import { harvestFresh } from "./harvest-fresh/preset.js";
import { hearthClassic } from "./hearth-classic/preset.js";
import { lumenEditorial } from "./lumen-editorial/preset.js";
import { pressJuice } from "./press-juice/preset.js";
import { pressSoda } from "./press-soda/preset.js";
import { remedyHerbal } from "./remedy-herbal/preset.js";
import { threadCampaign } from "./thread-campaign/preset.js";
import type { PresetDefinition } from "./types.js";

export type { PresetDefinition };

/** Sorted by id (deterministic iteration for registry export). */
export const presets: Record<string, PresetDefinition> = {
  [circuitSpec.id]: circuitSpec,
  [harvestFresh.id]: harvestFresh,
  [hearthClassic.id]: hearthClassic,
  [lumenEditorial.id]: lumenEditorial,
  [pressJuice.id]: pressJuice,
  [pressSoda.id]: pressSoda,
  [remedyHerbal.id]: remedyHerbal,
  [threadCampaign.id]: threadCampaign,
};

export function getPreset(id: string): PresetDefinition {
  const p = presets[id];
  if (!p) throw new Error(`Unknown preset "${id}". Known: ${Object.keys(presets).join(", ")}`);
  return p;
}
