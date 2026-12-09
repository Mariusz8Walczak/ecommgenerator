// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseYaml } from "@ecomm/manifest";
import { FACTORY_ROOT } from "@ecomm/registry";
import { generateShop } from "./index.js";

const raw = () => parseYaml(readFileSync(join(FACTORY_ROOT, "fixtures/manifests/juice-press.yaml"), "utf8")) as Record<string, unknown>;

describe("generator: shipping.inpost on WooCommerce", () => {
  const m = raw();
  m["features"] = [...new Set([...(m["features"] as string[]), "shipping.inpost"])];
  const result = generateShop(m);
  const files = new Map(result.files.map((f) => [f.path, f]));
  const text = (p: string) => files.get(p)!.content.toString("utf8");

  it("ships the locker mu-plugin and a locker rate in the user-owned shipping.json", () => {
    expect(result.ctx.modules.some((x) => x.id === "shipping.inpost")).toBe(true);
    expect(files.get("backend/mu-plugins/ecomm-inpost.php")?.owner).toBe("generated");
    const shipping = JSON.parse(text("backend/config/shipping.json"));
    expect(files.get("backend/config/shipping.json")?.owner).toBe("user");
    const methods = shipping.shippingZones[0].methods as { type: string; title: string; pickupPoint?: string }[];
    expect(methods.filter((x) => x.pickupPoint === "inpost").map((x) => x.title)).toEqual(["Paczkomat InPost"]);
  });

  it("README documents lockers; env holds only names", () => {
    expect(text("backend/README.md")).toContain("## Paczkomaty InPost");
    const env = text("backend/.env.example");
    expect(env).toMatch(/^INPOST_API_TOKEN=$/m);
    expect(env).toMatch(/^INPOST_POINTS_API=$/m);
  });

  it("README explains label printing via the InPost plugin", () => {
    expect(text("backend/README.md")).toContain("_parcel_machine_id");
  });

  it("the storefront ships the pickup points route", () => {
    expect(files.has("storefront/app/routes/api.pickup-points.ts")).toBe(true);
    expect(text("storefront/app/routes.ts")).toContain('route(p.pickupPointsApi, "routes/api.pickup-points.ts")');
    expect(text("packages/template-atelier/src/routing/paths.ts")).toContain('pickupPointsApi: "api/paczkomaty"');
  });

  it("shops without the module get no locker plugin or locker rate", () => {
    const r = generateShop(raw());
    expect(r.files.some((f) => f.path === "backend/mu-plugins/ecomm-inpost.php")).toBe(false);
    const shipping = JSON.parse(r.files.find((f) => f.path === "backend/config/shipping.json")!.content.toString("utf8"));
    expect(JSON.stringify(shipping)).not.toContain("pickupPoint\":");
  });
});
