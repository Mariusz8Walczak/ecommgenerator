/**
 * Product import from a client CSV (mapping: config/product-mapping.json, same format as the WooCommerce importer).
 * Idempotent: products are matched by handle (slug column or slugified name), variants by SKU; unchanged products
 * are not written. Run: npm run import:products -- data/produkty.csv [--dry-run] [--mapping config/product-mapping.json]
 * Compliance gate (PRD-014): legal data from data/compliance.json, rules from config/compliance.json; products with
 * `block` gaps are not imported, the report goes to out/import-report.json.
 */
import { readFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { pathToFileURL } from "node:url";
import { AdminClient } from "./lib/admin.ts";
import { parseCsv } from "./lib/csv.ts";
import { BACKEND_DIR, flag, loadEnv, option } from "./lib/env.ts";
import { type ProductMapping, rowsToDrafts } from "./lib/importer.ts";
import { Counts, syncProduct, type SyncContext } from "./lib/products.ts";
import { complianceGate, type ComplianceConfig, legalDataFor, loadComplianceConfig, loadLegalData, type ProductLegalData, writeImportReport, writeLegalMetafields } from "./lib/compliance.ts";
import { getShopInfo, primaryLocation, publicationIdsFromEnv, resolvePublicationIds } from "./provision.ts";

export async function importProducts(
  client: AdminClient,
  csvText: string,
  mapping: ProductMapping,
  opts: { dryRun?: boolean; publicationIds?: string[]; log?: (m: string) => void; compliance?: ComplianceConfig | null; legalData?: Record<string, ProductLegalData> } = {},
): Promise<{ counts: Counts; warnings: string[]; complianceReport: Record<string, unknown> }> {
  const parsed = rowsToDrafts(parseCsv(csvText, mapping.delimiter ?? ";"), mapping);
  const legal = opts.legalData ?? {};
  const gate = complianceGate(parsed.drafts, legal, opts.compliance ?? null);
  const drafts = gate.accepted;
  const warnings = [...parsed.warnings, ...gate.rejected.map((r) => `${r.handle}: rejected by compliance (${r.issues.map((i) => i.rule).join(", ")}) - see out/import-report.json`)];
  const info = await getShopInfo(client);
  const counts = new Counts();
  const ctx: SyncContext = { client, publicationIds: resolvePublicationIds(info, opts.publicationIds), locationId: primaryLocation(info), counts, dryRun: opts.dryRun, log: opts.log };
  for (const d of drafts) {
    const r = await syncProduct(ctx, d);
    await writeLegalMetafields(client, r.product?.id, legalDataFor(d, legal), opts.dryRun);
  }
  return { counts, warnings, complianceReport: gate.report };
}

async function main(): Promise<void> {
  loadEnv();
  const argv = process.argv.slice(2);
  const file = argv.find((a) => !a.startsWith("--") && a !== option(argv, "mapping"));
  if (!file) throw new Error("Usage: npm run import:products -- <file.csv> [--dry-run] [--mapping config/product-mapping.json]");
  const abs = (p: string) => (isAbsolute(p) ? p : join(process.cwd(), p));
  const mapping = JSON.parse(readFileSync(abs(option(argv, "mapping") ?? join(BACKEND_DIR, "config/product-mapping.json")), "utf8")) as ProductMapping;
  const dryRun = flag(argv, "dry-run");
  const client = AdminClient.fromEnv(process.env, { log: (m) => console.log(m) });
  const compliance = { compliance: loadComplianceConfig(join(BACKEND_DIR, "config/compliance.json")), legalData: loadLegalData(join(BACKEND_DIR, "data/compliance.json")) };
  const { counts, warnings, complianceReport } = await importProducts(client, readFileSync(abs(file), "utf8"), mapping, { dryRun, publicationIds: publicationIdsFromEnv(), log: (m) => console.log(m), ...compliance });
  writeImportReport(join(BACKEND_DIR, "out/import-report.json"), complianceReport);
  for (const w of warnings) console.warn(`warning: ${w}`);
  console.log(`\nimport ${dryRun ? "(dry run, nothing written) " : ""}done (${client.requests} requests):\n${counts.report()}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
