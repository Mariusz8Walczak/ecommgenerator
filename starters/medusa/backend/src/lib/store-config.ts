/**
 * Provisioning input: config/store.json + config/shipping.json (same shape as the WooCommerce starter, so the
 * generator derives both from the manifest the same way). Pure parsing - no Medusa imports.
 */
import fs from "node:fs"
import path from "node:path"
import { toMinor } from "./money"

export interface TaxRateConfig {
  country: string
  /** "23.0000" */
  rate: string
  name: string
  /** "" = standard rate (region default); anything else = tax class -> product type named `name` */
  class: string
}

export interface StoreConfig {
  storeName?: string
  currency: string
  baseCountry: string
  sellingCountries: string[]
  pricesIncludeTax: boolean
  taxRates: TaxRateConfig[]
  /** WooCommerce-style ids ("bacs") or Medusa provider ids ("pp_..."). */
  payments?: string[]
  regionName?: string
  salesChannel?: string
  publishableKeyTitle?: string
  stockLocation?: { name: string; city?: string; countryCode?: string; address1?: string; postalCode?: string }
}

export interface ShippingMethodConfig {
  type: "flat_rate" | "local_pickup"
  title: string
  cost: string
  pickupPoint?: string
  etaDays?: [number, number]
}

export interface ShippingZoneConfig {
  name: string
  countries: string[]
  methods: ShippingMethodConfig[]
  freeShippingFrom?: string
}

export interface ShippingConfig {
  shippingZones: ShippingZoneConfig[]
}

export const DEFAULTS = {
  storeName: "Sklep",
  salesChannel: "Sklep internetowy",
  publishableKeyTitle: "Storefront",
  stockLocation: { name: "Magazyn główny", city: "", countryCode: "PL", address1: "", postalCode: "" },
} as const

/** WooCommerce payment ids the generator writes -> Medusa payment provider ids. */
const PAYMENT_MAP: Record<string, string> = {
  bacs: "pp_system_default",
  cod: "pp_system_default",
}

export function configDir(): string {
  return path.resolve(process.cwd(), process.env.ECOMM_CONFIG_DIR || "../config")
}

export function readJson<T>(file: string): T {
  const raw = fs.readFileSync(file, "utf8").replace(/^﻿/, "")
  return JSON.parse(raw) as T
}

export function loadConfig(dir = configDir()): { store: StoreConfig; shipping: ShippingConfig } {
  return {
    store: readJson<StoreConfig>(path.join(dir, "store.json")),
    shipping: readJson<ShippingConfig>(path.join(dir, "shipping.json")),
  }
}

export function regionName(store: StoreConfig): string {
  if (store.regionName) return store.regionName
  const c = store.sellingCountries.map((x) => x.toUpperCase())
  return c.length === 1 && c[0] === "PL" ? "Polska" : `${store.currency.toUpperCase()} ${c.join(", ")}`
}

/** Payment provider ids for the region; unknown Woo ids are returned separately (warned, not fatal). */
export function paymentProviders(store: StoreConfig): { ids: string[]; unknown: string[] } {
  const ids = new Set<string>()
  const unknown: string[] = []
  for (const p of store.payments ?? []) {
    if (p.startsWith("pp_")) ids.add(p)
    else if (PAYMENT_MAP[p]) ids.add(PAYMENT_MAP[p])
    else unknown.push(p)
  }
  if (ids.size === 0) ids.add("pp_system_default")
  return { ids: [...ids].sort(), unknown }
}

export function taxCode(rate: TaxRateConfig): string {
  return `vat-${Number(rate.rate)}`
}

export function slug(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ł/g, "l")
    .replace(/Ł/g, "L")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
}

export interface DesiredPrice {
  currency_code: string
  amount: number
  rules?: { attribute: string; operator: "gte"; value: number }[]
}

/** Flat price + free shipping above the threshold (price rule on item_total) for delivery methods. */
export function shippingPrices(method: ShippingMethodConfig, zone: ShippingZoneConfig, currency: string): DesiredPrice[] {
  const cc = currency.toLowerCase()
  const cost = toMinor(method.cost) / 100
  const prices: DesiredPrice[] = [{ currency_code: cc, amount: cost }]
  if (method.type === "flat_rate" && zone.freeShippingFrom && cost > 0) {
    prices.push({ currency_code: cc, amount: 0, rules: [{ attribute: "item_total", operator: "gte", value: toMinor(zone.freeShippingFrom) / 100 }] })
  }
  return prices
}

/** Order-independent signature to compare desired vs stored shipping prices. */
export function priceSignature(prices: { currency_code?: string | null; amount: unknown; rules?: { attribute: string; operator: string; value: unknown }[] }[]): string {
  return prices
    .map((p) => {
      const rules = (p.rules ?? []).map((r) => `${r.attribute}${r.operator}${toMinor(r.value)}`).sort().join("&")
      return `${(p.currency_code ?? "").toLowerCase()}:${toMinor(p.amount)}${rules ? `[${rules}]` : ""}`
    })
    .sort()
    .join("|")
}

export function shippingMetadata(method: ShippingMethodConfig, zone: ShippingZoneConfig): Record<string, unknown> {
  const m: Record<string, unknown> = { ecomm_method_type: method.type }
  if (method.pickupPoint) {
    m.ecomm_requires_pickup_point = true
    m.ecomm_pickup_point_provider = method.pickupPoint
  }
  if (method.etaDays) m.ecomm_eta_days = `${method.etaDays[0]}-${method.etaDays[1]}`
  if (method.type === "flat_rate" && zone.freeShippingFrom) m.ecomm_free_shipping_from = toMinor(zone.freeShippingFrom)
  return m
}
