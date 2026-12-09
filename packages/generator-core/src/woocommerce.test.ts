// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseYaml } from "@ecomm/manifest";
import { FACTORY_ROOT } from "@ecomm/registry";
import { generateShop } from "./index.js";

const raw = (name: string) => parseYaml(readFileSync(join(FACTORY_ROOT, "fixtures/manifests", name), "utf8")) as Record<string, unknown>;

describe("woocommerce backend adapter (PRD-006)", () => {
  const result = generateShop(raw("juice-press.yaml"));
  const files = new Map(result.files.map((f) => [f.path, f]));
  const json = (p: string) => JSON.parse(files.get(p)!.content.toString("utf8"));

  it("plans the backend with correct ownership", () => {
    expect(result.ctx.platform.id).toBe("woocommerce");
    for (const p of ["backend/docker-compose.yml", "backend/mu-plugins/ecomm-headless.php", "backend/scripts/provision.sh", "backend/config/store.json", "backend/config/plugins.json", "backend/README.md"]) {
      expect(files.get(p)?.owner, p).toBe("generated");
    }
    expect(files.get("backend/config/shipping.json")?.owner).toBe("user");
  });

  it("store.json derives currency, countries and VAT classes from the manifest", () => {
    const store = json("backend/config/store.json");
    expect(store.currency).toBe("PLN");
    expect(store.sellingCountries).toEqual(["PL"]);
    expect(store.taxRates.map((r: { rate: string }) => r.rate)).toEqual(["23.0000", "8.0000", "5.0000"]);
    expect(store.payments).toEqual(["bacs", "ecomm_p24"]);
  });

  it("installs only plugins with a verified slug + exact version; the rest are manual steps", () => {
    const plugins = json("backend/config/plugins.json").plugins;
    expect(plugins[0]).toEqual({ slug: "woocommerce", version: "11.3.1", module: "core" });
    for (const p of plugins) expect(p.version).toMatch(/^\d+\.\d+\.\d+$/);
    const readme = files.get("backend/README.md")!.content.toString("utf8");
    expect(readme).toContain("invoicing.fakturownia");
  });

  it("no secret values in generated backend files", () => {
    const env = files.get("backend/.env.example")!.content.toString("utf8");
    expect(env).toMatch(/^WP_ADMIN_PASSWORD=$/m);
    expect(env).toMatch(/^DB_PASSWORD=$/m);
  });

  it("shops on a platform without an adapter get no backend directory", () => {
    const m = raw("fashion-campaign.yaml");
    m["platform"] = { choice: "shopware", constraints: [] };
    const shop = generateShop(m);
    expect(shop.ctx.platform.id).toBe("shopware");
    expect(shop.files.some((f) => f.path.startsWith("backend/"))).toBe(false);
  });

  it("ships the product importer; mapping is user-owned, client data stays out of git", () => {
    for (const f of ["backend/importer/import.php", "backend/importer/lib.php", "backend/scripts/import-products.sh", "backend/importer/sample-products.csv"]) expect(files.get(f)?.owner, f).toBe("generated");
    expect(files.get("backend/config/product-mapping.json")?.owner).toBe("user");
    expect(files.get("backend/.gitignore")!.content.toString("utf8")).toMatch(/^data\/\*$/m);
    const env = files.get("backend/.env.example")!.content.toString("utf8");
    expect(env).toMatch(/^CURRENT_WC_KEY=$/m);
    expect(env).toMatch(/^CURRENT_WC_SECRET=$/m);
    expect(files.get("backend/README.md")!.content.toString("utf8")).toContain("import-products.sh csv");
  });
});
