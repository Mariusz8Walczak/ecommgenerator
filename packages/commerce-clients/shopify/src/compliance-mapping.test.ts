import { describe, expect, it } from "vitest";
import { COMPLIANCE_METAFIELD_KEYS } from "../../../registry/src/compliance.js";
import { toCompliance } from "./mapping.js";
import { PRODUCT_METAFIELD_IDS, SHOPIFY_METAFIELDS } from "./metafields.js";

describe("compliance metafields (PRD-014)", () => {
  it("every metafield key a compliance rule reads is a PRODUCT json metafield in namespace ecomm, exposed to the Storefront API", () => {
    const defs = Object.values(SHOPIFY_METAFIELDS) as { ownerType: string; namespace: string; key: string; type: string; custom: boolean }[];
    for (const key of COMPLIANCE_METAFIELD_KEYS) {
      const def = defs.find((d) => d.namespace === "ecomm" && d.key === key);
      expect(def, key).toMatchObject({ ownerType: "PRODUCT", type: "json", custom: true });
      expect(PRODUCT_METAFIELD_IDS).toContain(`{namespace: "ecomm", key: "${key}"}`);
    }
  });

  it("maps the JSON object; Shopify productType fills a missing catalogue type", () => {
    expect(toCompliance({ fcc: { type: "id", value: "X" } }, "Headphones")).toEqual({ fcc: { type: "id", value: "X" }, productType: "headphones" });
    expect(toCompliance({ productType: "monitor" }, "Displays")).toEqual({ productType: "monitor" });
    expect(toCompliance(undefined, "x")).toBeUndefined();
    expect(toCompliance(["not", "an", "object"], null)).toBeUndefined();
    expect(toCompliance("text", null)).toBeUndefined();
  });
});
