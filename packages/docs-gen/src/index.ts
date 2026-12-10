import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Eta } from "eta";
import type { Manifest, OpenQuestion } from "@ecomm/manifest";
import type { Module, Platform, Preset, Registry, Template } from "@ecomm/registry";
import type { ComplianceSelection, Recommendation } from "@ecomm/recommender";

/**
 * Shop documents from Eta templates + registry fragments (PRD-004, ADR-003). No LLM, no clock:
 * the only inputs are the resolved manifest, the registry and the recommendation.
 */
export const TEMPLATES_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "templates");

export interface DocsContext {
  generatorVersion: string;
  manifestHash: string;
  registry: Registry;
  manifest: Manifest;
  recommendation: Recommendation;
  platform: Platform;
  template: Template;
  preset: Preset;
  /** Modules of the manifest, ordered by registry moduleCategories, then id (FR-004-03). */
  modules: Module[];
  openQuestions: OpenQuestion[];
  /** Compliance profiles and rules selected for the shop (PRD-014); absent = section shows "no profiles". */
  compliance?: ComplianceSelection;
  /** Shop README only (PRD-012 FR-012-09): every planned file path of the shop repo. */
  shopFiles?: readonly string[];
  /** Shop README only: adapter that runs the storefront ("shopify", "woocommerce" or "mock"). */
  adapterId?: string;
  /** Shop README only: CI runs e2e, a11y and Lighthouse without a backend (mock catalogue). */
  mockMode?: boolean;
}

export interface Requirement {
  id: string;
  area: string;
  text: string;
  source: string;
}

/** Fixed area order and id codes (FR-004-04: REQ-<area>-<nn> in assembly order). */
export const AREAS: { id: string; code: string; label: string }[] = [
  { id: "catalog", code: "CAT", label: "Katalog" },
  { id: "checkout", code: "CHK", label: "Koszyk i checkout" },
  { id: "fulfillment", code: "FUL", label: "Realizacja zamówień" },
  { id: "account", code: "ACC", label: "Konto klienta" },
  { id: "content", code: "CNT", label: "Treści" },
  { id: "marketing", code: "MKT", label: "Marketing" },
  { id: "integrations", code: "INT", label: "Integracje" },
  { id: "legal", code: "LEG", label: "Prawo i zgodność" },
];

const PAGE_LABELS: Record<string, string> = {
  "404": "Strona 404",
  about: "O nas",
  account: "Konto klienta",
  blog: "Blog",
  cart: "Koszyk",
  category: "Kategoria (listing)",
  checkout: "Checkout",
  cms: "Strona treści (CMS)",
  contact: "Kontakt",
  faq: "FAQ",
  home: "Strona główna",
  landing: "Landing page",
  product: "Karta produktu",
};

export const LABELS = {
  productTypes: { configurable: "konfigurowalne", digital: "cyfrowe", "made-to-order": "na zamówienie", physical: "fizyczne", service: "usługi", subscription: "subskrypcje" } as Record<string, string>,
  segments: { b2b: "B2B (firmy)", b2c: "B2C (klienci indywidualni)" } as Record<string, string>,
  migrate: { categories: "kategorie", content: "treści", coupons: "kupony", customers: "klienci", orders: "zamówienia", products: "produkty", redirects: "przekierowania", reviews: "opinie" } as Record<string, string>,
  legalDoc: { "client-provides": "dostarcza klient", "draft-for-lawyer": "szkic do weryfikacji przez prawnika", ready: "gotowe" } as Record<string, string>,
  budget: { enterprise: "enterprise", l: "L", m: "M", s: "S", unknown: "❓ do ustalenia" } as Record<string, string>,
  pages: PAGE_LABELS,
  hosting: { saas: "SaaS", self: "self-hosted" } as Record<string, string>,
  support: { app: "aplikacja (instalacja ręczna)", custom: "własna implementacja", native: "wbudowane", none: "brak", package: "pakiet", plugin: "wtyczka" } as Record<string, string>,
};

/** Base requirements every shop gets, before module fragments. */
function baseRequirements(m: Manifest): { area: string; text: string; source: string }[] {
  const out: { area: string; text: string; source: string }[] = [
    { area: "catalog", text: `Drzewo kategorii zgodne z manifestem (${m.catalog.categories.length} kategorii głównych), adresy /kategoria/<slug>.`, source: "manifest.catalog.categories" },
    { area: "catalog", text: "Karta produktu: galeria, cena brutto z walutą z manifestu, dostępność, warianty, dane strukturalne JSON-LD Product.", source: "template" },
    { area: "checkout", text: "Koszyk i checkout jednostronicowy: dane, dostawa, płatność, zgody; strona podziękowania z numerem zamówienia.", source: "template" },
    { area: "legal", text: "Linki do regulaminu, polityki prywatności i zwrotów w stopce i w checkoucie (akceptacja regulaminu obowiązkowa).", source: "manifest.legal" },
  ];
  if (m.catalog.variants.enabled === true) out.splice(2, 0, { area: "catalog", text: `Warianty produktu po atrybutach: ${(m.catalog.variants.attributes ?? []).join(", ") || "do ustalenia"}.`, source: "manifest.catalog.variants" });
  if (m.catalog.configurator?.enabled) out.splice(2, 0, { area: "catalog", text: `Konfigurator produktu według reguł: ${m.catalog.configurator.rules ?? "do ustalenia"}.`, source: "manifest.catalog.configurator" });
  if (m.market.segments.includes("b2b")) out.push({ area: "account", text: "Konta firmowe B2B: rejestracja z NIP i akceptacją przez sklep.", source: "manifest.market.segments" });
  if (m.template.pages.includes("account")) out.push({ area: "account", text: "Konto klienta: logowanie, rejestracja, historia zamówień, adresy.", source: "manifest.template.pages" });
  return out;
}

export function buildRequirements(ctx: DocsContext): Requirement[] {
  const raw = [...baseRequirements(ctx.manifest), ...ctx.modules.flatMap((mod) => mod.requirements.map((r) => ({ area: r.area, text: r.text, source: `module:${mod.id}` })))];
  const out: Requirement[] = [];
  for (const area of AREAS) {
    let n = 0;
    for (const r of raw.filter((x) => x.area === area.id)) {
      n += 1;
      out.push({ id: `REQ-${area.code}-${String(n).padStart(2, "0")}`, area: area.id, text: r.text, source: r.source });
    }
  }
  const unknownAreas = raw.filter((r) => !AREAS.some((a) => a.id === r.area));
  if (unknownAreas.length) throw new Error(`Nieznany obszar wymagań: ${unknownAreas.map((r) => r.area).join(", ")}`);
  return out;
}

export function docHeader(ctx: Pick<DocsContext, "generatorVersion" | "manifestHash">): string {
  return `<!-- @generated by ecommgenerator v${ctx.generatorVersion} · manifest sha256:${ctx.manifestHash} — nie edytuj ręcznie: zmień ecomm.manifest.yaml i uruchom ecomm generate; własne notatki w docs/notes/ -->`;
}

const h = {
  /** Value or a visible "to be decided" marker (skill ecomm-docs-authoring rule 2). */
  v: (value: unknown): string => (value === undefined || value === null || value === "unknown" || value === "" ? "❓ do ustalenia" : String(value)),
  yn: (value: unknown): string => (value === true ? "tak" : value === false ? "nie" : "❓ do ustalenia"),
  list: (items: readonly unknown[] | undefined, labels?: Record<string, string>): string => {
    if (!items || items.length === 0) return "—";
    return items.map((i) => (i === "unknown" ? "❓ do ustalenia" : labels?.[String(i)] ?? String(i))).join(", ");
  },
  label: (labels: Record<string, string>, key: unknown): string => (key === "unknown" ? "❓ do ustalenia" : labels[String(key)] ?? String(key)),
  mermaid: (s: string): string => s.split('"').join("'"),
  nodeId: (s: string): string => s.replace(/[^a-z0-9]/g, "_"),
  signed: (n: number): string => (n > 0 ? `+${n}` : String(n)),
  cell: (s: string): string => s.replace(/\|/g, "\\|").replace(/\n/g, " "),
};

let eta: Eta | undefined;
function engine(): Eta {
  eta ??= new Eta({ views: TEMPLATES_DIR, autoEscape: false, autoTrim: false, cache: true, useWith: false });
  return eta;
}

export const DOCS = [
  { path: "docs/00-brief.md", template: "brief" },
  { path: "docs/01-prd.md", template: "prd" },
  { path: "docs/02-architecture.md", template: "architecture" },
  { path: "docs/03-data-migration.md", template: "data-migration" },
  { path: "docs/04-content-plan.md", template: "content-plan" },
  { path: "docs/05-launch-checklist.md", template: "launch-checklist" },
  { path: "docs/compliance/matrix.md", template: "compliance-matrix" },
] as const;

export function renderDoc(template: string, ctx: DocsContext): string {
  const data = { ...ctx, h, LABELS, AREAS, header: docHeader(ctx), requirements: buildRequirements(ctx) };
  const out = engine().render(`./${template}`, data);
  // Collapse runs of blank lines left by conditional blocks; exactly one trailing newline.
  return `${out.replace(/\r\n/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trimEnd()}\n`;
}

/** All shop documents (PRD-004 table), in fixed order. */
export function renderDocs(ctx: DocsContext): { path: string; content: string; template: string }[] {
  return DOCS.map((d) => ({ path: d.path, template: `docs-gen:${d.template}`, content: renderDoc(d.template, ctx) }));
}

/** Shop-level text files rendered from the same engine (README, CLAUDE.md). */
export function renderShopFile(template: "shop-readme" | "shop-claude", ctx: DocsContext): string {
  if (template === "shop-readme") return renderDoc(readmeLanguage(ctx.manifest) === "en" ? "shop-readme-en" : "shop-readme", { ...ctx, readme: readmeFacts(ctx) } as DocsContext);
  return renderDoc(template, ctx);
}

/** README language (FR-012-09): English for en-* shops, Polish otherwise - same primary-language rule as the storefront. */
export function readmeLanguage(m: Manifest): "en" | "pl" {
  const lang = m.market.languages.includes("pl") ? "pl" : (m.market.languages[0] ?? "pl");
  return lang.toLowerCase().startsWith("en") ? "en" : "pl";
}

export interface ReadmeModule {
  id: string;
  label: string;
  support: string;
  note: string;
}

/** Facts the shop README states, derived only from the manifest, registry and plan (nothing is claimed by hand). */
export interface ReadmeFacts {
  adapter: string;
  mockMode: boolean;
  files: { complianceMatrix: boolean; accessibility: boolean; license: boolean; assetsLicenses: boolean; lighthouse: boolean; deploy: boolean };
  /** Modules the platform covers natively or with a package/plugin; those with a note need a step in the platform admin. */
  configured: ReadmeModule[];
  /** Modules that need an app install, custom work, or are not available on the platform. */
  pending: ReadmeModule[];
  demoUrl: string | null;
  manifestExcerpt: string;
  /** From manifest project.license (only meaningful when files.license). */
  licenseName: string;
}

const FLOW = (v: readonly unknown[]) => `[${v.map((x) => String(x)).join(", ")}]`;

export function readmeFacts(ctx: DocsContext): ReadmeFacts {
  const m = ctx.manifest;
  const files = new Set(ctx.shopFiles ?? []);
  const has = (prefix: string) => [...files].some((f) => f === prefix || f.startsWith(`${prefix}/`));
  const rows = ctx.modules.map((mod) => {
    const impl = (mod.implementations as Record<string, { support: string; note?: string }>)[ctx.platform.id];
    return { id: mod.id, label: mod.label, support: impl?.support ?? "none", note: impl?.note ?? "" };
  });
  const ready = new Set(["native", "package", "plugin"]);
  const domain = m.infra.domain;
  const excerpt = [
    "project:",
    `  slug: ${m.project.slug}`,
    `  name: ${JSON.stringify(m.project.name)}`,
    "catalog:",
    `  niche: ${m.catalog.niche}`,
    "market:",
    `  countries: ${FLOW(m.market.countries)}`,
    `  languages: ${FLOW(m.market.languages)}`,
    `  currencies: ${FLOW(m.market.currencies)}`,
    `features: ${FLOW(m.features)}`,
    "template:",
    `  choice: ${m.template.choice}`,
    `  preset: ${m.template.preset}`,
    "platform:",
    `  choice: ${m.platform.choice}`,
  ].join("\n");
  return {
    adapter: ctx.adapterId ?? "mock",
    mockMode: ctx.mockMode ?? true,
    files: {
      complianceMatrix: files.has("docs/compliance/matrix.md"),
      accessibility: has("docs/accessibility"),
      license: files.has("LICENSE"),
      assetsLicenses: files.has("docs/assets-licenses.md"),
      deploy: files.has("docs/deploy.md"),
      lighthouse: files.has("lighthouserc.json"),
    },
    configured: rows.filter((r) => ready.has(r.support)),
    pending: rows.filter((r) => !ready.has(r.support)),
    demoUrl: typeof domain === "string" && domain !== "unknown" && domain !== "" ? `https://${domain}` : null,
    manifestExcerpt: excerpt,
    licenseName: m.project.license?.spdx === "MIT" ? "MIT" : "proprietary",
  };
}
