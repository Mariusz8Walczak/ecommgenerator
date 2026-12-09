import { z } from "zod";
import type { ComplianceRegistry } from "./compliance.js";

const id = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
const exactVersion = z.string().regex(/^\d+\.\d+\.\d+$/, "Wersja musi być przypięta (x.y.z), bez ^, ~ i latest");

export const PLATFORM_IDS = ["medusa", "shopify", "shopware", "woocommerce"] as const;
export const platformId = z.enum(PLATFORM_IDS);
export type PlatformId = z.infer<typeof platformId>;

export const capability = z.enum(["b2bPricing", "compare", "reviews", "wishlist"]);

export const platformSchema = z.strictObject({
  id: platformId,
  name: z.string(),
  hosting: z.enum(["saas", "self"]),
  license: z.string(),
  costModel: z.string(),
  automationLevel: z.enum(["full", "high", "partial"]),
  adapterStatus: z.enum(["available", "planned"]),
  capabilities: z.array(capability),
  strengths: z.array(z.string()).min(1),
  limits: z.array(z.string()).min(1),
  brief: z.string(),
});
export type Platform = z.infer<typeof platformSchema>;

export const presetSchema = z.strictObject({
  id,
  family: id,
  label: z.string(),
  niches: z.array(id).min(1),
  mockCatalog: id,
  requiredCapabilities: z.array(capability),
  optionalCapabilities: z.array(capability),
  referenceDemos: z.array(z.string()),
});
export type Preset = z.infer<typeof presetSchema>;

export const templateSchema = z.strictObject({
  id,
  name: z.string(),
  version: exactVersion,
  pageTypes: z.array(z.string()),
  defaultPreset: id,
  presets: z.array(presetSchema).min(1),
});
export type Template = z.infer<typeof templateSchema>;

export const supportLevel = z.enum(["app", "custom", "native", "none", "package", "plugin"]);
export type SupportLevel = z.infer<typeof supportLevel>;

export const implementationSchema = z.strictObject({
  support: supportLevel,
  package: z.string().optional(),
  /** Installable id on the platform's package source (wordpress.org slug, composer name...). Set only when verified. */
  slug: z.string().regex(/^[a-z0-9@/._-]+$/).optional(),
  version: exactVersion.optional(),
  note: z.string().optional(),
});

export const moduleSchema = z.strictObject({
  id: z.string().regex(/^[a-z0-9]+\.[a-z0-9-]+$/),
  category: id,
  label: z.string(),
  brief: z.string(),
  storefront: z.string().optional(),
  configKeys: z.array(z.string().regex(/^[A-Z][A-Z0-9_]*$/)),
  implementations: z.strictObject({
    medusa: implementationSchema,
    shopify: implementationSchema,
    shopware: implementationSchema,
    woocommerce: implementationSchema,
  }),
  requirements: z.array(z.strictObject({ area: id, text: z.string() })).min(1),
  checklist: z.array(z.string()).min(1),
  tasks: z
    .array(
      z.strictObject({
        key: id,
        phase: z.enum(["discovery", "setup", "catalog", "checkout", "content", "qa", "launch"]),
        priority: z.enum(["high", "low", "medium"]),
        title: z.string(),
        description: z.string(),
      }),
    )
    .min(1),
});
export type Module = z.infer<typeof moduleSchema>;

export type Condition =
  | { always: true }
  | { all: Condition[] }
  | { any: Condition[] }
  | { not: Condition }
  | { path: string; op: Op; value?: unknown };

export const OPS = ["contains", "containsAny", "eq", "exists", "in", "ne", "notContains", "notIn", "sizeGte"] as const;
export type Op = (typeof OPS)[number];

export const conditionSchema: z.ZodType<Condition> = z.lazy(() =>
  z.union([
    z.strictObject({ always: z.literal(true) }),
    z.strictObject({ all: z.array(conditionSchema).min(1) }),
    z.strictObject({ any: z.array(conditionSchema).min(1) }),
    z.strictObject({ not: conditionSchema }),
    z.strictObject({ path: z.string().min(1), op: z.enum(OPS), value: z.unknown().optional() }),
  ]),
);

export const ruleSchema = z.strictObject({
  id,
  when: conditionSchema,
  effect: z.strictObject({
    score: z.record(z.string(), z.number().int()).optional(),
    exclude: z.array(z.string()).optional(),
  }),
  reason: z.string().min(1),
});
export type Rule = z.infer<typeof ruleSchema>;

export const ruleFileSchema = z.strictObject({
  target: z.enum(["platform", "preset"]),
  rules: z.array(ruleSchema),
});

export const nichesSchema = z.strictObject({
  supported: z.array(z.strictObject({ id, label: z.string(), aliases: z.array(id).optional() })),
  unsupported: z.array(z.strictObject({ id, label: z.string(), aliases: z.array(id) })),
});
export type Niches = z.infer<typeof nichesSchema>;

export const registryMetaSchema = z.strictObject({
  registryVersion: z.string().regex(/^\d{4}\.\d{1,2}\.\d+$/, "registryVersion: RRRR.M.licznik"),
  moduleCategories: z.array(id).min(1),
});

export interface Registry {
  registryVersion: string;
  moduleCategories: string[];
  platforms: Platform[];
  templates: Template[];
  modules: Module[];
  niches: Niches;
  rules: { platform: Rule[]; preset: Rule[] };
  /** registry/compliance (ADR-010, PRD-014). Empty when the directory is absent. */
  compliance: ComplianceRegistry;
}
