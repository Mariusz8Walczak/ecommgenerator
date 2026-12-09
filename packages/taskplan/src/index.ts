import type { Manifest, OpenQuestion } from "@ecomm/manifest";
import type { Module, Platform } from "@ecomm/registry";

/**
 * manifest -> taskplan.json (PRD-004 FR-004-05/06). English only (task-manager requirement),
 * stable keys (`epic.<phase>`, `issue.<phase>.<slug>`), deterministic order. No server ids here:
 * those live in taskplan.state.json written by the ecomm-taskmanager-sync skill.
 */

export type Priority = "high" | "medium" | "low";

export interface TaskplanIssue {
  key: string;
  type: "task";
  title: string;
  description: string;
  priority: Priority;
  tags: string[];
  blockedBy: string[];
}

export interface TaskplanEpic {
  key: string;
  title: string;
  description: string;
  issues: TaskplanIssue[];
}

export interface Taskplan {
  taskplanVersion: 1;
  project: { slug: string; name: string; description: string };
  anchor: { title: string; description: string };
  epics: TaskplanEpic[];
}

export interface TaskplanInput {
  manifest: Manifest;
  platform: Platform;
  presetId: string;
  /** Ordered: registry module category order, then id. */
  modules: Module[];
  openQuestions: OpenQuestion[];
}

const PHASE_META: Record<string, { title: string; description: string }> = {
  discovery: { title: "Discovery", description: "Close every open question from the manifest (fields marked unknown) and confirm scope with the client." },
  setup: { title: "Setup", description: "Repository, environments, platform backend and storefront wiring." },
  catalog: { title: "Catalog", description: "Categories, products, attributes, prices and media on the platform." },
  checkout: { title: "Checkout", description: "Payments, shipping, invoicing and the headless checkout flow." },
  content: { title: "Content", description: "Pages, legal documents, consent and marketing content." },
  qa: { title: "QA", description: "End-to-end tests of every requirement and order path." },
  launch: { title: "Launch", description: "Domain, analytics, monitoring and go-live." },
};

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export function buildTaskplan(input: TaskplanInput): Taskplan {
  const { manifest: m, platform, modules, openQuestions } = input;
  const phases = m.delivery.phases.length ? m.delivery.phases : ["discovery", "setup", "catalog", "checkout", "content", "qa", "launch"];
  const fallbackPhase = phases[phases.length - 1]!;
  const issuesByPhase = new Map<string, TaskplanIssue[]>(phases.map((p) => [p, []]));
  const add = (phase: string, issue: Omit<TaskplanIssue, "type" | "tags" | "blockedBy" | "key"> & { slug: string; tags?: string[]; blockedBy?: string[] }) => {
    const target = issuesByPhase.has(phase) ? phase : fallbackPhase;
    const key = `issue.${target}.${issue.slug}`;
    const tags = [...new Set([target, ...(issue.tags ?? [])])].sort();
    issuesByPhase.get(target)!.push({ key, type: "task", title: issue.title, description: issue.description, priority: issue.priority, tags, blockedBy: issue.blockedBy ?? [] });
    return key;
  };

  // Discovery: one task per unknown field (FR-004-06).
  for (const q of openQuestions) {
    add("discovery", {
      slug: `clarify-${slugify(q.path)}`,
      title: `Clarify manifest field ${q.path}`,
      description: `The field \`${q.path}\` (wizard step ${q.step}, ${q.level}) is "unknown" in ecomm.manifest.yaml. Get the answer from the client, update the manifest and regenerate.`,
      priority: q.level === "required" ? "high" : q.level === "recommended" ? "medium" : "low",
      tags: ["open-question"],
    });
  }

  // Platform + storefront baseline.
  add("setup", { slug: "init-repo", title: "Initialize the shop repository", description: "git init, first commit of the generated files, `pnpm install` and `pnpm ecomm verify` = 0.", priority: "high", tags: ["repo"] });
  add("setup", {
    slug: `provision-${platform.id}`,
    title: `Provision the ${platform.name} backend`,
    description: `Local ${platform.name} environment for this shop (${platform.hosting === "saas" ? "store and API credentials" : "Docker stack"}). The factory adapter is ${platform.adapterStatus}; until then the storefront runs on the mock CommerceClient.`,
    priority: "high",
    tags: ["platform", platform.id],
  });
  add("setup", {
    slug: "storefront-client",
    title: `Connect the storefront to ${platform.name}`,
    description: `Replace the mock CommerceClient in storefront/app/lib/commerce.server.ts with the ${platform.name} client and keep capabilities in sync.`,
    priority: "high",
    tags: ["storefront", platform.id],
  });
  add("catalog", { slug: "categories", title: "Create the category tree", description: `Create ${m.catalog.categories.length} top-level categories from catalog.categories with slugs and SEO descriptions.`, priority: "medium", tags: ["catalog"] });
  add("catalog", {
    slug: "import-products",
    title: "Import products",
    description: `Import products from source "${m.catalog.productData.source}" (SKU range ${m.catalog.skuCount}); validate variants, prices and media against the sample.`,
    priority: "high",
    tags: ["catalog", "migration"],
  });
  if (m.currentSite?.migrate.includes("redirects")) {
    add("launch", { slug: "redirects", title: "Configure 301 redirects from the old shop", description: "Build the redirect map from top URLs, categories and products; test each redirect.", priority: "high", tags: ["migration", "seo"] });
  }
  for (const item of ["customers", "orders", "reviews", "coupons", "content"] as const) {
    if (m.currentSite?.migrate.includes(item)) {
      add("catalog", { slug: `migrate-${item}`, title: `Migrate ${item} from the current shop`, description: `Import ${item} from ${m.currentSite.platform} and verify counts against the source.`, priority: "medium", tags: ["migration"] });
    }
  }
  add("content", { slug: "legal-documents", title: "Publish legal documents", description: `Terms (${m.legal.terms}), privacy policy (${m.legal.privacyPolicy}) and returns (${m.legal.returns}) pages, linked in the footer and checkout.`, priority: "high", tags: ["legal"] });

  // Modules (FR-004-03 order).
  for (const mod of modules) {
    for (const t of mod.tasks) {
      add(t.phase, { slug: `${mod.id.replace(/\./g, "-")}-${t.key}`, title: t.title, description: t.description, priority: t.priority, tags: ["module", mod.category] });
    }
  }

  add("qa", { slug: "e2e-order-paths", title: "Test all order paths end to end", description: "Every payment x shipping combination, emails, invoices; each REQ-* from docs/01-prd.md checked.", priority: "high", tags: ["test"] });
  const qaKeys = issuesByPhase.get(issuesByPhase.has("qa") ? "qa" : fallbackPhase)!.map((i) => i.key);
  add("launch", { slug: "go-live", title: "Go live", description: `Point ${m.infra.domain === "unknown" ? "the production domain" : m.infra.domain} to production, enable analytics after consent, monitoring and backups (docs/05-launch-checklist.md).`, priority: "high", tags: ["launch"], blockedBy: qaKeys });

  return {
    taskplanVersion: 1,
    project: { slug: m.delivery.taskManager?.projectSlug ?? m.project.slug, name: m.project.name, description: `E-commerce shop ${m.project.name} on ${platform.name} with the atelier storefront (preset ${input.presetId}).` },
    anchor: { title: `${m.project.name} - shop v1`, description: "Generated from ecomm.manifest.yaml by Ecommgenerator. Epics follow delivery phases; issues come from registry modules, the platform and open questions." },
    epics: phases.map((p) => ({ key: `epic.${p}`, title: PHASE_META[p]?.title ?? p, description: PHASE_META[p]?.description ?? "", issues: issuesByPhase.get(p)! })),
  };
}
