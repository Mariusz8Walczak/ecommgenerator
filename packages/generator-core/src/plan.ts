import { join } from "node:path";
import { stringifyManifest } from "@ecomm/manifest";
import { renderDocs, renderShopFile, type DocsContext } from "@ecomm/docs-gen";
import { buildTaskplan } from "@ecomm/taskplan";
import type { ShopContext } from "./context.js";
import { compareStrings, listFiles, readNormalized, sha256, text } from "./fsutil.js";
import { brandTokensCss, hashHeader, presetStylesTs, shopConfigTs, viteConfigTs } from "./storefront.js";
import { adapterFor, GENERATOR_VERSION, MANIFEST_FILE } from "./version.js";
import { backendComplianceConfig, complianceConfigTs } from "./compliance.js";
import { caddyfile, composeFile, DEPLOY_FILES, deployDoc, dockerfile, dockerignore, licenseText, wantsDeployKit, wantsLicense } from "./deploy.js";
import { ciWorkflow, gitleaksToml, lighthouseRc, preCommitConfig, runsInMockMode } from "./ci.js";
import { SHOPIFY_COPIED, SHOPIFY_STARTER, SHOPIFY_USER_COPIED, shopifyReadme, shopifyShippingSeed, shopifyStoreConfig } from "./adapters/shopify.js";
import { WOO_COPIED, WOO_STARTER, WOO_USER_COPIED, wooModuleFiles, wooPlugins, wooReadme, wooShippingSeed, wooStoreConfig } from "./adapters/woocommerce.js";

export type Owner = "generated" | "user";

/** FR-003-02: what will be written, without content. `source` says where the bytes come from. */
export interface PlanEntry {
  path: string;
  owner: Owner;
  source: string;
}

export interface RenderedFile extends PlanEntry {
  content: Buffer;
  sha256: string;
}

/** Vendored factory directories (ADR-006: shop repo has no runtime dependency on the factory). */
export const VENDORED = [
  { from: "packages/storefront-kit", to: "packages/storefront-kit" },
  { from: "templates/atelier", to: "packages/template-atelier" },
  { from: "packages/commerce-clients/woocommerce", to: "packages/commerce-clients/woocommerce" },
] as const;

/** Platforms whose shops vendor their own CommerceClient (and lockfile) instead of the default set above. */
const PLATFORM_CLIENT: Readonly<Record<string, { client: string; pkg: string }>> = {
  shopify: { client: "packages/commerce-clients/shopify", pkg: "@ecomm/commerce-client-shopify" },
};
const DEFAULT_CLIENT_PKG = "@ecomm/commerce-client-woocommerce";

export function vendoredFor(platformId: string): ReadonlyArray<{ from: string; to: string }> {
  const own = PLATFORM_CLIENT[adapterFor(platformId).id];
  if (!own) return VENDORED;
  return [...VENDORED.filter((v) => !v.from.startsWith("packages/commerce-clients/")), { from: own.client, to: own.client }];
}

/** Shop workspace lockfile: per platform when its dependencies differ (starters/shop-workspace/<platform>/). */
export function lockfileFor(platformId: string): string {
  return PLATFORM_CLIENT[adapterFor(platformId).id] ? `starters/shop-workspace/${adapterFor(platformId).id}/pnpm-lock.yaml` : "starters/shop-workspace/pnpm-lock.yaml";
}

const STARTER = "starters/storefront";
/** Starter files the generator writes itself instead of copying verbatim. */
const STARTER_GENERATED = new Set(["app/lib/commerce.server.ts", "app/lib/compliance.config.ts", "app/lib/preset-styles.ts", "app/lib/shop.config.ts", "package.json", "tsconfig.json", "vite.config.ts"]);
const STARTER_USER = new Set(["app/overrides/components.ts"]);

/** Root devDependencies of the shop workspace, pinned to the factory's versions. */
const SHOP_DEV_DEPS = ["@types/node", "@types/react", "@types/react-dom", "react", "react-dom", "typescript"] as const;

export function plan(ctx: ShopContext): PlanEntry[] {
  const out: PlanEntry[] = [
    { path: ".env.example", owner: "generated", source: "gen:env-example" },
    { path: ".gitattributes", owner: "generated", source: "gen:gitattributes" },
    { path: ".gitignore", owner: "generated", source: "gen:gitignore" },
    { path: ".nvmrc", owner: "generated", source: "copy:.nvmrc" },
    { path: "CLAUDE.md", owner: "generated", source: "docs-gen:shop-claude" },
    { path: "README.md", owner: "generated", source: "docs-gen:shop-readme" },
    { path: MANIFEST_FILE, owner: "generated", source: "gen:manifest" },
    { path: "docs/notes/README.md", owner: "user", source: "gen:notes-readme" },
    { path: "package.json", owner: "generated", source: "gen:root-package-json" },
    { path: "pnpm-lock.yaml", owner: "generated", source: `copy:${lockfileFor(ctx.platform.id)}` },
    { path: "pnpm-workspace.yaml", owner: "generated", source: "gen:pnpm-workspace" },
    { path: "taskplan.json", owner: "generated", source: "taskplan" },
    { path: "tsconfig.base.json", owner: "generated", source: "copy:tsconfig.base.json" },
    { path: "storefront/app/brand-tokens.css", owner: "generated", source: "gen:brand-tokens" },
    { path: "storefront/app/lib/preset-styles.ts", owner: "generated", source: "gen:preset-styles" },
    { path: "storefront/app/lib/shop.config.ts", owner: "generated", source: "gen:shop-config" },
    { path: "storefront/package.json", owner: "generated", source: "gen:storefront-package-json" },
    { path: "storefront/app/lib/commerce.server.ts", owner: "generated", source: `copy:starters/storefront-clients/${adapterFor(ctx.platform.id).id}.commerce.server.ts` },
    { path: "storefront/tsconfig.json", owner: "generated", source: "gen:storefront-tsconfig" },
    { path: "storefront/vite.config.ts", owner: "generated", source: "gen:vite-config" },
  ];
  // Showcase readiness (PRD-012): CI, secret scanning, offline lock check, Lighthouse budgets.
  out.push(
    { path: ".github/workflows/ci.yml", owner: "generated", source: "gen:ci-workflow" },
    { path: ".gitleaks.toml", owner: "generated", source: "gen:gitleaks" },
    { path: ".pre-commit-config.yaml", owner: "generated", source: "gen:pre-commit" },
    { path: "scripts/verify-lock.mjs", owner: "generated", source: "copy:starters/shop-workspace/scripts/verify-lock.mjs" },
  );
  if (runsInMockMode(ctx)) out.push({ path: "lighthouserc.json", owner: "generated", source: "gen:lighthouserc" });
  // Seeds written once (owner: user): license and own-server deploy kit, declared in the manifest (ECOMMGEN-182).
  if (wantsLicense(ctx.manifest)) out.push({ path: "LICENSE", owner: "user", source: "gen:license" });
  if (wantsDeployKit(ctx.manifest)) for (const p of DEPLOY_FILES) out.push({ path: p, owner: "user", source: `gen:deploy:${p}` });
  if (ctx.platform.id === "woocommerce") {
    for (const rel of WOO_COPIED) out.push({ path: `backend/${rel}`, owner: "generated", source: `copy:${WOO_STARTER}/${rel}` });
    for (const rel of wooModuleFiles(ctx)) out.push({ path: `backend/${rel}`, owner: "generated", source: `copy:${WOO_STARTER}/${rel}` });
    for (const f of WOO_USER_COPIED) out.push({ path: `backend/${f.to}`, owner: "user", source: `copy:${WOO_STARTER}/${f.from}` });
    out.push({ path: "backend/README.md", owner: "generated", source: "gen:woo-readme" });
    out.push({ path: "backend/config/plugins.json", owner: "generated", source: "gen:woo-plugins" });
    out.push({ path: "backend/config/shipping.json", owner: "user", source: "gen:woo-shipping" });
    out.push({ path: "backend/config/store.json", owner: "generated", source: "gen:woo-store" });
  }
  if (ctx.platform.id === "shopify") {
    for (const rel of SHOPIFY_COPIED) out.push({ path: `backend/${rel}`, owner: "generated", source: `copy:${SHOPIFY_STARTER}/${rel}` });
    for (const f of SHOPIFY_USER_COPIED) out.push({ path: `backend/${f.to}`, owner: "user", source: `copy:${SHOPIFY_STARTER}/${f.from}` });
    out.push({ path: "backend/README.md", owner: "generated", source: "gen:shopify-readme" });
    out.push({ path: "backend/config/shipping.json", owner: "user", source: "gen:shopify-shipping" });
    out.push({ path: "backend/config/store.json", owner: "generated", source: "gen:shopify-store" });
    out.push({ path: "backend/config/compliance.json", owner: "generated", source: "gen:backend-compliance" });
  }
  out.push({ path: "storefront/app/lib/compliance.config.ts", owner: "generated", source: "gen:compliance-config" });
  for (const d of renderDocsPlan()) out.push({ path: d.path, owner: "generated", source: d.source });
  for (const v of vendoredFor(ctx.platform.id)) {
    // test/ holds test doubles (e.g. the fake Store API) - never shipped to shops.
    for (const rel of listFiles(join(ctx.factoryRoot, v.from), (r) => r === "test")) out.push({ path: `${v.to}/${rel}`, owner: "generated", source: `copy:${v.from}/${rel}` });
  }
  for (const rel of listFiles(join(ctx.factoryRoot, STARTER))) {
    if (STARTER_GENERATED.has(rel)) continue;
    out.push({ path: `storefront/${rel}`, owner: STARTER_USER.has(rel) ? "user" : "generated", source: `copy:${STARTER}/${rel}` });
  }
  const seen = new Set<string>();
  for (const e of out) {
    if (seen.has(e.path)) throw new Error(`Duplicate planned path: ${e.path}`);
    seen.add(e.path);
  }
  return out.sort((a, b) => compareStrings(a.path, b.path));
}

function renderDocsPlan(): { path: string; source: string }[] {
  return [
    { path: "docs/00-brief.md", source: "docs-gen:brief" },
    { path: "docs/01-prd.md", source: "docs-gen:prd" },
    { path: "docs/02-architecture.md", source: "docs-gen:architecture" },
    { path: "docs/03-data-migration.md", source: "docs-gen:data-migration" },
    { path: "docs/04-content-plan.md", source: "docs-gen:content-plan" },
    { path: "docs/05-launch-checklist.md", source: "docs-gen:launch-checklist" },
    { path: "docs/compliance/matrix.md", source: "docs-gen:compliance-matrix" },
  ];
}

function docsContext(ctx: ShopContext): DocsContext {
  return {
    generatorVersion: GENERATOR_VERSION,
    manifestHash: ctx.manifestHash,
    registry: ctx.registry,
    manifest: ctx.manifest,
    recommendation: ctx.recommendation,
    platform: ctx.platform,
    template: ctx.template,
    preset: ctx.preset,
    modules: ctx.modules,
    openQuestions: ctx.openQuestions,
    compliance: ctx.compliance,
  };
}

const json = (v: unknown) => `${JSON.stringify(v, null, 2)}\n`;

function readJson(ctx: ShopContext, rel: string): Record<string, unknown> {
  return JSON.parse(readNormalized(join(ctx.factoryRoot, rel)).toString("utf8")) as Record<string, unknown>;
}

function envExample(ctx: ShopContext): string {
  const lines = [hashHeader(), "# Sekrety sklepu — tylko nazwy. Wartości wpisz do .env (nigdy do repo ani manifestu)."];
  const seen = new Set<string>();
  const group = (title: string, names: string[]) => {
    const fresh = names.filter((n) => !seen.has(n));
    if (!fresh.length) return;
    lines.push("", `# ${title}`);
    for (const n of fresh) {
      seen.add(n);
      lines.push(`${n}=`);
    }
  };
  for (const mod of ctx.modules) group(`moduł ${mod.id}`, [...mod.configKeys].sort(compareStrings));
  const access = ctx.manifest.currentSite?.access ?? {};
  group("currentSite.access", Object.keys(access).map((k) => access[k]!.secretRef).sort(compareStrings));
  const analytics = ctx.manifest.integrations.analytics as Record<string, unknown>;
  group(
    "integrations.analytics",
    Object.keys(analytics)
      .map((k) => analytics[k])
      .filter((v): v is { secretRef: string } => typeof v === "object" && v !== null && "secretRef" in v)
      .map((v) => v.secretRef)
      .sort(compareStrings),
  );
  group("infra.secrets", [...(ctx.manifest.infra.secrets ?? [])]);
  if (ctx.platform.id === "woocommerce") {
    lines.push("", "# storefront -> backend WooCommerce (adres witryny WordPress, bez /wp-json)", "WOO_STORE_API_URL=http://localhost:8080");
  }
  if (ctx.platform.id === "shopify") {
    lines.push(
      "",
      "# Shopify (backend/README.md). Bez SHOPIFY_STORE_DOMAIN lub SHOPIFY_STOREFRONT_TOKEN storefront działa na katalogu mock.",
      "SHOPIFY_STORE_DOMAIN=",
      "SHOPIFY_STOREFRONT_TOKEN=",
      "SHOPIFY_STOREFRONT_TOKEN_TYPE=public",
      "# backend/ (Admin API): para client credentials z Dev Dashboard albo stały token starej custom app",
      "SHOPIFY_CLIENT_ID=",
      "SHOPIFY_CLIENT_SECRET=",
      "SHOPIFY_ADMIN_ACCESS_TOKEN=",
    );
  }
  return lines.join("\n");
}

function renderEntry(ctx: ShopContext, e: PlanEntry, docs: Map<string, string>): Buffer {
  if (e.source.startsWith("copy:")) return readNormalized(join(ctx.factoryRoot, e.source.slice(5)));
  if (e.source.startsWith("docs-gen:")) {
    const name = e.source.slice(9);
    if (name === "shop-readme") return text(renderShopFile(name, { ...docsContext(ctx), shopFiles: plan(ctx).map((p) => p.path), adapterId: adapterFor(ctx.platform.id).id, mockMode: runsInMockMode(ctx) }));
    if (name === "shop-claude") return text(renderShopFile(name, docsContext(ctx)));
    const content = docs.get(e.path);
    if (content === undefined) throw new Error(`No document rendered for ${e.path}`);
    return text(content);
  }
  switch (e.source) {
    case "taskplan":
      return text(json(buildTaskplan({ manifest: ctx.manifest, platform: ctx.platform, presetId: ctx.preset.id, modules: ctx.modules, openQuestions: ctx.openQuestions })));
    case "gen:manifest":
      return text(stringifyManifest(ctx.manifest, { header: `# Kanoniczny manifest sklepu — źródło prawdy dla ecommgenerator v${GENERATOR_VERSION}. Edytuj, potem: ecomm generate … --force\n` }));
    case "gen:env-example":
      return text(envExample(ctx));
    case "gen:gitattributes":
      return text("* text=auto eol=lf\n*.png binary\n*.jpg binary\n*.webp binary\n*.woff2 binary");
    case "gen:ci-workflow":
      return text(ciWorkflow(ctx));
    case "gen:gitleaks":
      return text(gitleaksToml());
    case "gen:pre-commit":
      return text(preCommitConfig());
    case "gen:lighthouserc":
      return text(json(lighthouseRc(ctx)));
    case "gen:gitignore":
      return text(["node_modules/", "build/", "dist/", ".react-router/", "coverage/", ".env", ".env.*", "!.env.example", "*.log", ".lighthouseci/"].join("\n"));
    case "gen:license":
      return text(licenseText(ctx.manifest));
    case "gen:deploy:.dockerignore":
      return text(dockerignore());
    case "gen:deploy:Dockerfile":
      return text(dockerfile(ctx));
    case "gen:deploy:deploy/Caddyfile":
      return text(caddyfile(ctx));
    case "gen:deploy:deploy/docker-compose.yml":
      return text(composeFile(ctx));
    case "gen:deploy:docs/deploy.md":
      return text(deployDoc(ctx));
    case "gen:notes-readme":
      return text("# Notatki zespołu\n\nTen katalog należy do zespołu sklepu (`owner: user`) — generator go nie nadpisuje. Uzupełnienia do briefu i PRD piszcie tutaj.");
    case "gen:root-package-json": {
      const factory = readJson(ctx, "package.json");
      const factoryDev = (factory["devDependencies"] ?? {}) as Record<string, string>;
      const devDependencies: Record<string, string> = {};
      for (const dep of SHOP_DEV_DEPS) {
        const v = factoryDev[dep];
        if (!v) throw new Error(`Factory package.json has no devDependency ${dep}`);
        devDependencies[dep] = v;
      }
      return text(
        json({
          name: `shop-${ctx.manifest.project.slug}`,
          private: true,
          packageManager: factory["packageManager"],
          engines: factory["engines"],
          type: "module",
          scripts: {
            dev: "pnpm --filter storefront dev",
            build: "pnpm --filter storefront build",
            start: "pnpm --filter storefront start",
            typecheck: "pnpm --filter storefront typecheck",
            verify: "node scripts/verify-lock.mjs",
          },
          devDependencies,
        }),
      );
    }
    case "gen:pnpm-workspace":
      return text(`${hashHeader()}\npackages:\n  - "packages/*"\n  - "packages/commerce-clients/*"\n  - "storefront"`);
    case "gen:woo-readme":
      return text(wooReadme(ctx));
    case "gen:woo-plugins":
      return text(json({ plugins: wooPlugins(ctx).install }));
    case "gen:woo-store":
      return text(json(wooStoreConfig(ctx)));
    case "gen:shopify-readme":
      return text(shopifyReadme(ctx));
    case "gen:shopify-store":
      return text(json(shopifyStoreConfig(ctx)));
    case "gen:shopify-shipping":
      return text(json(shopifyShippingSeed(ctx)));
    case "gen:woo-shipping":
      return text(json(wooShippingSeed(ctx)));
    case "gen:brand-tokens":
      return text(brandTokensCss(ctx));
    case "gen:preset-styles":
      return text(presetStylesTs(ctx));
    case "gen:shop-config":
      return text(shopConfigTs(ctx));
    case "gen:compliance-config":
      return text(complianceConfigTs(ctx));
    case "gen:backend-compliance":
      return text(json(backendComplianceConfig(ctx.compliance)));
    case "gen:vite-config":
      return text(viteConfigTs());
    case "gen:storefront-package-json": {
      const pkg = readJson(ctx, `${STARTER}/package.json`);
      const own = PLATFORM_CLIENT[adapterFor(ctx.platform.id).id];
      if (own) {
        // Swap the default client for the platform's own one, keeping the dependency order sorted.
        const deps = { ...(pkg["dependencies"] as Record<string, string>) };
        delete deps[DEFAULT_CLIENT_PKG];
        deps[own.pkg] = "workspace:*";
        pkg["dependencies"] = Object.fromEntries(Object.keys(deps).sort(compareStrings).map((k) => [k, deps[k]!]));
      }
      return text(json({ ...pkg, name: "storefront" }));
    }
    case "gen:storefront-tsconfig": {
      const ts = readJson(ctx, `${STARTER}/tsconfig.json`);
      return text(json({ ...ts, extends: "../tsconfig.base.json" }));
    }
  }
  throw new Error(`Unknown plan source ${e.source}`);
}

/** render: no clock, network or env; every byte derives from manifest + registry + factory files. */
export function render(ctx: ShopContext, entries: PlanEntry[]): RenderedFile[] {
  const docs = new Map(renderDocs(docsContext(ctx)).map((d) => [d.path, d.content]));
  return entries.map((e) => {
    const content = renderEntry(ctx, e, docs);
    return { ...e, content, sha256: sha256(content) };
  });
}

