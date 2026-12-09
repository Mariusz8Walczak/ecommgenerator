import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BACKEND_DIR } from "./env.ts";

/** backend/config/store.json - written by the generator from the manifest (owner: generated). */
export interface StoreConfig {
  storeName: string;
  currency: string;
  baseCountry: string;
  sellingCountries: string[];
  pricesIncludeTax: boolean;
  /** Storefront locale (BCP 47), e.g. "pl-PL" or "en-US". */
  locale: string;
  weightUnit: "KILOGRAMS" | "GRAMS" | "POUNDS" | "OUNCES";
  markets: MarketConfig[];
  /** Placeholder pages created once (body = placeholder in the shop language, replaced by the client text). */
  pages: { handle: string; title: string; body: string }[];
  discounts: { code: string; title: string; percentage: number }[];
  storefrontToken: { title: string };
  /** Demo product set for seed-demo (from catalog.niche). */
  demo?: "electronics" | "jewelry" | "grocery";
}

export interface MarketConfig {
  handle: string;
  name: string;
  countries: string[];
  currency: string;
}

/** backend/config/shipping.json - owned by the shop team (costs are a business decision). */
export interface ShippingConfig {
  shippingZones: ShippingZone[];
}

export interface ShippingZone {
  name: string;
  countries: string[];
  /** Currency of `cost` / `freeShippingFrom`; defaults to the store currency. */
  currency?: string;
  methods: ShippingMethod[];
  /** Cart subtotal (major units, "500.00") from which delivery is free. */
  freeShippingFrom?: string | null;
}

export interface ShippingMethod {
  type: "flat_rate" | "local_pickup";
  title: string;
  cost: string;
  /** local_pickup only: DeliveryLocalPickupTime, default TWENTY_FOUR_HOURS. */
  pickupTime?: string;
  instructions?: string;
}

function readJson<T>(rel: string, dir = BACKEND_DIR): T {
  return JSON.parse(readFileSync(join(dir, rel), "utf8")) as T;
}

export function loadStoreConfig(dir = BACKEND_DIR): StoreConfig {
  return readJson<StoreConfig>("config/store.json", dir);
}

export function loadShippingConfig(dir = BACKEND_DIR): ShippingConfig {
  return readJson<ShippingConfig>("config/shipping.json", dir);
}
