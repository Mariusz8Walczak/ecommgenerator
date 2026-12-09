/**
 * Idempotent provisioning of a Medusa v2 shop from config/store.json + config/shipping.json.
 *   pnpm provision        (= medusa exec ./src/scripts/provision.ts)
 * Every entity is looked up (name / code / value / title) before it is created; existing ones are updated
 * only when they differ. The run ends with entity counts and a created/updated summary - a second run must
 * report "created 0, updated 0".
 *
 * Creates: product types for VAT classes + deposit, region (currency, countries, tax-inclusive prices,
 * payment providers), tax regions with default + per-product-type rates, sales channel, stock location
 * (linked to the manual fulfillment provider and the sales channel), shipping profile, fulfillment sets
 * (delivery + pickup) with service zones and shipping options, store defaults, a publishable API key
 * linked to the sales channel (token written to ./.publishable-key, gitignored).
 */
import fs from "node:fs"
import path from "node:path"
import type { ExecArgs, TaxRateDTO, UpdateShippingOptionDTO } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import {
  createApiKeysWorkflow,
  createProductTypesWorkflow,
  createRegionsWorkflow,
  createSalesChannelsWorkflow,
  createShippingOptionsWorkflow,
  createShippingProfilesWorkflow,
  createStockLocationsWorkflow,
  createStoresWorkflow,
  createTaxRatesWorkflow,
  createTaxRegionsWorkflow,
  linkSalesChannelsToApiKeyWorkflow,
  linkSalesChannelsToStockLocationWorkflow,
  updateRegionsWorkflow,
  updateSalesChannelsWorkflow,
  updateShippingOptionsWorkflow,
  updateStoresWorkflow,
} from "@medusajs/medusa/core-flows"
import { DEPOSIT_PRODUCT_TYPE, DEPOSIT_TAX_CODE } from "../lib/deposit"
import {
  DEFAULTS,
  loadConfig,
  paymentProviders,
  priceSignature,
  regionName,
  shippingMetadata,
  shippingPrices,
  slug,
  taxCode,
  type ShippingMethodConfig,
} from "../lib/store-config"
import { toMinor } from "../lib/money"

const MANUAL_PROVIDER = "manual_manual"
type Ref = { id: string } | null
const TAX_PROVIDER = "tp_system"

export default async function provision({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const link = container.resolve(ContainerRegistrationKeys.LINK)
  const productModule = container.resolve(Modules.PRODUCT)
  const taxModule = container.resolve(Modules.TAX)
  const fulfillment = container.resolve(Modules.FULFILLMENT)
  const salesChannelModule = container.resolve(Modules.SALES_CHANNEL)
  const apiKeyModule = container.resolve(Modules.API_KEY)
  const stockLocationModule = container.resolve(Modules.STOCK_LOCATION)
  const storeModule = container.resolve(Modules.STORE)
  const regionModule = container.resolve(Modules.REGION)

  const { store: cfg, shipping } = loadConfig()
  const currency = cfg.currency.toLowerCase()
  const countries = [...cfg.sellingCountries].map((c) => c.toLowerCase()).sort()
  const created: string[] = []
  const updated: string[] = []
  const log = (kind: "created" | "updated", what: string) => {
    ;(kind === "created" ? created : updated).push(what)
    logger.info(`[provision] ${kind}: ${what}`)
  }

  // 1. Product types = tax classes (Medusa v2 tax rules target product types) + the deposit type
  const typeValues = [
    ...cfg.taxRates.filter((r) => r.class !== "").map((r) => r.name),
    DEPOSIT_PRODUCT_TYPE,
  ]
  const existingTypes = (await productModule.listProductTypes()).filter((t) => typeValues.includes(t.value))
  const missingTypes = typeValues.filter((v) => !existingTypes.some((t) => t.value === v))
  if (missingTypes.length) {
    await createProductTypesWorkflow(container).run({ input: { product_types: missingTypes.map((value) => ({ value })) } })
    missingTypes.forEach((v) => log("created", `product type "${v}"`))
  }
  const types = (await productModule.listProductTypes()).filter((t) => typeValues.includes(t.value))
  const typeId = (value: string) => types.find((t) => t.value === value)!.id

  // 2. Region (currency + countries + tax-inclusive price preference + payment providers)
  const payments = paymentProviders(cfg)
  if (payments.unknown.length) {
    logger.warn(`[provision] payment ids without a Medusa provider (install the module, then re-run): ${payments.unknown.join(", ")}`)
  }
  const name = regionName(cfg)
  // Storefront reads region.metadata.ecomm_free_shipping_threshold (minor units) for "free shipping from" banners
  const thresholds = shipping.shippingZones.filter((z) => z.freeShippingFrom).map((z) => toMinor(z.freeShippingFrom!))
  const regionMeta: Record<string, unknown> = thresholds.length ? { ecomm_free_shipping_threshold: Math.min(...thresholds) } : {}
  let [region] = await regionModule.listRegions({ name }, { relations: ["countries"] })
  if (!region) {
    const { result } = await createRegionsWorkflow(container).run({
      input: {
        regions: [
          {
            name,
            currency_code: currency,
            countries,
            payment_providers: payments.ids,
            automatic_taxes: true,
            is_tax_inclusive: cfg.pricesIncludeTax,
            metadata: regionMeta,
          },
        ],
      },
    })
    region = result[0] as typeof region
    log("created", `region "${name}"`)
  } else {
    const { data: rp } = await query.graph({ entity: "region", fields: ["id", "payment_providers.id"], filters: { id: region.id } })
    const haveCountries = (region.countries ?? []).map((c) => c.iso_2).sort()
    const haveProviders = (rp[0]?.payment_providers ?? []).map((p: { id: string } | null) => p!.id).sort()
    const { data: prefs } = await query.graph({
      entity: "price_preference",
      fields: ["is_tax_inclusive"],
      filters: { attribute: "region_id", value: region.id },
    })
    const inclusive = prefs[0]?.is_tax_inclusive ?? false
    if (
      region.currency_code !== currency ||
      haveCountries.join() !== countries.join() ||
      haveProviders.join() !== payments.ids.join() ||
      inclusive !== cfg.pricesIncludeTax ||
      Object.entries(regionMeta).some(([k, v]) => (region.metadata ?? {})[k] !== v)
    ) {
      await updateRegionsWorkflow(container).run({
        input: {
          selector: { id: region.id },
          update: {
            currency_code: currency,
            countries,
            payment_providers: payments.ids,
            is_tax_inclusive: cfg.pricesIncludeTax,
            metadata: { ...(region.metadata ?? {}), ...regionMeta },
          },
        },
      })
      log("updated", `region "${name}"`)
    }
  }

  // 3. Tax regions: default rate (class "") on the country, other classes as rates with product-type rules
  for (const country of countries) {
    const rates = cfg.taxRates.filter((r) => r.country.toLowerCase() === country)
    const standard = rates.find((r) => r.class === "") ?? rates[0]
    let taxRegion = (await taxModule.listTaxRegions({ country_code: country })).find((t) => !t.province_code)
    if (!taxRegion) {
      const { result } = await createTaxRegionsWorkflow(container).run({
        input: [
          {
            country_code: country,
            provider_id: TAX_PROVIDER,
            default_tax_rate: standard ? { name: standard.name, rate: Number(standard.rate), code: taxCode(standard) } : undefined,
          },
        ],
      })
      taxRegion = result[0]
      log("created", `tax region ${country.toUpperCase()}${standard ? ` (default ${standard.name})` : ""}`)
    }
    const existingRates = (await taxModule.listTaxRates({ tax_region_id: taxRegion!.id }, { relations: ["rules"] })) as (TaxRateDTO & {
      rules?: { reference: string; reference_id: string }[]
    })[]
    const wanted = [
      ...rates
        .filter((r) => r !== standard)
        .map((r) => ({ code: taxCode(r), name: r.name, rate: Number(r.rate), typeId: typeId(r.name) })),
      { code: DEPOSIT_TAX_CODE, name: "Kaucja – poza VAT", rate: 0, typeId: typeId(DEPOSIT_PRODUCT_TYPE) },
    ]
    for (const w of wanted) {
      const have = existingRates.find((r) => r.code === w.code)
      if (have) {
        const ruleOk = (have.rules ?? []).some((rule) => rule.reference === "product_type" && rule.reference_id === w.typeId)
        if (!ruleOk || Number(have.rate) !== w.rate) {
          await taxModule.updateTaxRates(have.id, { rate: w.rate, rules: [{ reference: "product_type", reference_id: w.typeId }] })
          log("updated", `tax rate ${w.code}`)
        }
        continue
      }
      await createTaxRatesWorkflow(container).run({
        input: [
          {
            tax_region_id: taxRegion!.id,
            name: w.name,
            code: w.code,
            rate: w.rate,
            is_default: false,
            rules: [{ reference: "product_type", reference_id: w.typeId }],
          },
        ],
      })
      log("created", `tax rate ${w.code} (${w.rate}%) for product type "${types.find((t) => t.id === w.typeId)!.value}"`)
    }
  }

  // 4. Sales channel (the store's default one when it exists, otherwise by name)
  const channelName = cfg.salesChannel ?? DEFAULTS.salesChannel
  const [existingStore] = await storeModule.listStores({}, { relations: ["supported_currencies"] })
  let channel = existingStore?.default_sales_channel_id
    ? (await salesChannelModule.listSalesChannels({ id: existingStore.default_sales_channel_id }))[0]
    : undefined
  channel ??= (await salesChannelModule.listSalesChannels({ name: channelName }))[0]
  if (!channel) {
    const { result } = await createSalesChannelsWorkflow(container).run({
      input: { salesChannelsData: [{ name: channelName, description: "Storefront React (Store API)" }] },
    })
    channel = result[0]
    log("created", `sales channel "${channelName}"`)
  }
  if (channel.name !== channelName) {
    await updateSalesChannelsWorkflow(container).run({ input: { selector: { id: channel.id }, update: { name: channelName } } })
    log("updated", `sales channel "${channel.name}" -> "${channelName}"`)
  }

  // 5. Stock location + manual fulfillment provider + sales channel
  const loc = { ...DEFAULTS.stockLocation, ...(cfg.stockLocation ?? {}) }
  let [location] = await stockLocationModule.listStockLocations({ name: loc.name })
  if (!location) {
    const { result } = await createStockLocationsWorkflow(container).run({
      input: {
        locations: [
          {
            name: loc.name,
            address: { address_1: loc.address1 ?? "", city: loc.city ?? "", country_code: (loc.countryCode ?? "PL").toUpperCase(), postal_code: loc.postalCode ?? "" },
          },
        ],
      },
    })
    location = result[0]
    log("created", `stock location "${loc.name}"`)
  }
  const locationLinks = async () =>
    (
      await query.graph({
        entity: "stock_location",
        fields: ["id", "fulfillment_providers.id", "fulfillment_sets.id", "fulfillment_sets.type", "fulfillment_sets.name", "sales_channels.id"],
        filters: { id: location.id },
      })
    ).data[0]
  let links = await locationLinks()
  if (!(links.fulfillment_providers ?? []).some((p: Ref) => p?.id === MANUAL_PROVIDER)) {
    await link.create({ [Modules.STOCK_LOCATION]: { stock_location_id: location.id }, [Modules.FULFILLMENT]: { fulfillment_provider_id: MANUAL_PROVIDER } })
    log("created", `link stock location -> ${MANUAL_PROVIDER}`)
  }
  if (!(links.sales_channels ?? []).some((s: Ref) => s?.id === channel!.id)) {
    await linkSalesChannelsToStockLocationWorkflow(container).run({ input: { id: location.id, add: [channel.id] } })
    log("created", `link stock location -> sales channel`)
  }

  // 6. Shipping profile (default)
  let [profile] = await fulfillment.listShippingProfiles({ type: "default" })
  if (!profile) {
    const { result } = await createShippingProfilesWorkflow(container).run({ input: { data: [{ name: "Domyślny", type: "default" }] } })
    profile = result[0]
    log("created", `shipping profile "Domyślny"`)
  }

  // 7. Fulfillment sets (delivery / pickup) -> service zones -> shipping options
  for (const kind of ["shipping", "pickup"] as const) {
    const methodType: ShippingMethodConfig["type"] = kind === "shipping" ? "flat_rate" : "local_pickup"
    const zones = shipping.shippingZones.filter((z) => z.methods.some((m) => m.type === methodType))
    if (!zones.length) continue
    const setName = `${loc.name} – ${kind === "shipping" ? "dostawa" : "odbiór osobisty"}`
    let [set] = await fulfillment.listFulfillmentSets({ name: setName }, { relations: ["service_zones", "service_zones.geo_zones"] })
    if (!set) {
      set = await fulfillment.createFulfillmentSets({ name: setName, type: kind })
      log("created", `fulfillment set "${setName}"`)
    }
    links = await locationLinks()
    if (!(links.fulfillment_sets ?? []).some((s: Ref) => s?.id === set.id)) {
      await link.create({ [Modules.STOCK_LOCATION]: { stock_location_id: location.id }, [Modules.FULFILLMENT]: { fulfillment_set_id: set.id } })
      log("created", `link stock location -> fulfillment set "${setName}"`)
    }
    for (const zone of zones) {
      const zoneName = kind === "shipping" ? zone.name : `${zone.name} – odbiór osobisty`
      const zoneCountries = zone.countries.map((c) => c.toLowerCase()).sort()
      let [serviceZone] = await fulfillment.listServiceZones({ name: zoneName }, { relations: ["geo_zones"] })
      if (!serviceZone) {
        serviceZone = await fulfillment.createServiceZones({
          name: zoneName,
          fulfillment_set_id: set.id,
          geo_zones: zoneCountries.map((country_code) => ({ type: "country" as const, country_code })),
        })
        log("created", `service zone "${zoneName}"`)
      } else {
        const have = (serviceZone.geo_zones ?? []).filter((g) => g.type === "country").map((g) => g.country_code).sort()
        const missing = zoneCountries.filter((c) => !have.includes(c))
        if (missing.length) {
          await fulfillment.createGeoZones(missing.map((country_code) => ({ type: "country" as const, country_code, service_zone_id: serviceZone.id })))
          log("updated", `service zone "${zoneName}" (+${missing.join(",")})`)
        }
      }
      for (const method of zone.methods.filter((m) => m.type === methodType)) {
        const desired = shippingPrices(method, zone, currency)
        const metadata = shippingMetadata(method, zone)
        const { data: options } = await query.graph({
          entity: "shipping_option",
          fields: ["id", "name", "metadata", "prices.amount", "prices.currency_code", "prices.price_rules.attribute", "prices.price_rules.operator", "prices.price_rules.value"],
          filters: { name: method.title, service_zone_id: serviceZone.id },
        })
        const existing = options[0]
        if (!existing) {
          const { result } = await createShippingOptionsWorkflow(container).run({
            input: [
              {
                name: method.title,
                price_type: "flat",
                provider_id: MANUAL_PROVIDER,
                service_zone_id: serviceZone.id,
                shipping_profile_id: profile.id,
                type: { label: method.title, description: method.title, code: slug(`${kind}-${method.title}`) },
                prices: desired,
                rules: [
                  { attribute: "enabled_in_store", value: "true", operator: "eq" },
                  { attribute: "is_return", value: "false", operator: "eq" },
                ],
              },
            ],
          })
          await fulfillment.updateShippingOptions(result[0].id, { metadata } as UpdateShippingOptionDTO)
          log("created", `shipping option "${method.title}" (${priceSignature(desired)})`)
          continue
        }
        type StoredPrice = { currency_code: string | null; amount: unknown; price_rules?: ({ attribute: string; operator: string; value: unknown } | null)[] } | null
        const havePrices = (((existing as unknown as { prices?: StoredPrice[] }).prices ?? []) as StoredPrice[])
          .filter((p): p is NonNullable<StoredPrice> => !!p && !!p.currency_code)
          .map((p) => ({
            currency_code: p.currency_code,
            amount: p.amount,
            rules: (p.price_rules ?? []).filter((r): r is NonNullable<typeof r> => !!r),
          }))
        if (priceSignature(havePrices) !== priceSignature(desired)) {
          await updateShippingOptionsWorkflow(container).run({ input: [{ id: existing.id, prices: desired }] })
          log("updated", `shipping option "${method.title}" prices -> ${priceSignature(desired)}`)
        }
        const haveMeta = (existing.metadata ?? {}) as Record<string, unknown>
        if (Object.entries(metadata).some(([k, v]) => haveMeta[k] !== v)) {
          await fulfillment.updateShippingOptions(existing.id, { metadata: { ...haveMeta, ...metadata } } as UpdateShippingOptionDTO)
          log("updated", `shipping option "${method.title}" metadata`)
        }
      }
    }
  }

  // 8. Store defaults
  const storeName = cfg.storeName ?? DEFAULTS.storeName
  if (!existingStore) {
    await createStoresWorkflow(container).run({
      input: {
        stores: [
          {
            name: storeName,
            supported_currencies: [{ currency_code: currency, is_default: true, is_tax_inclusive: cfg.pricesIncludeTax }],
            default_sales_channel_id: channel.id,
          },
        ],
      },
    })
    log("created", `store "${storeName}"`)
  }
  const [store] = await storeModule.listStores({}, { relations: ["supported_currencies"] })
  const { data: curPrefs } = await query.graph({
    entity: "price_preference",
    fields: ["is_tax_inclusive"],
    filters: { attribute: "currency_code", value: currency },
  })
  const currencies = store.supported_currencies ?? []
  const currencyOk =
    currencies.length === 1 &&
    currencies[0].currency_code === currency &&
    currencies[0].is_default &&
    (curPrefs[0]?.is_tax_inclusive ?? false) === cfg.pricesIncludeTax
  if (
    !currencyOk ||
    store.name !== storeName ||
    store.default_sales_channel_id !== channel.id ||
    store.default_region_id !== region.id ||
    store.default_location_id !== location.id
  ) {
    await updateStoresWorkflow(container).run({
      input: {
        selector: { id: store.id },
        update: {
          name: storeName,
          supported_currencies: [{ currency_code: currency, is_default: true, is_tax_inclusive: cfg.pricesIncludeTax }],
          default_sales_channel_id: channel.id,
          default_region_id: region.id,
          default_location_id: location.id,
        },
      },
    })
    log("updated", `store "${storeName}" defaults`)
  }

  // 9. Publishable API key for the storefront, linked to the sales channel
  const keyTitle = cfg.publishableKeyTitle ?? DEFAULTS.publishableKeyTitle
  let [key] = (await apiKeyModule.listApiKeys({ type: "publishable", title: keyTitle })).filter((k) => !k.revoked_at)
  if (!key) {
    const { result } = await createApiKeysWorkflow(container).run({ input: { api_keys: [{ title: keyTitle, type: "publishable", created_by: "" }] } })
    key = result[0]
    log("created", `publishable API key "${keyTitle}"`)
  }
  const { data: keyLinks } = await query.graph({ entity: "api_key", fields: ["id", "sales_channels.id"], filters: { id: key.id } })
  if (!(keyLinks[0]?.sales_channels ?? []).some((s: Ref) => s?.id === channel!.id)) {
    await linkSalesChannelsToApiKeyWorkflow(container).run({ input: { id: key.id, add: [channel.id] } })
    log("created", `link publishable key -> sales channel`)
  }
  const keyFile = path.resolve(process.cwd(), ".publishable-key")
  const keyLine = `${key.token}\n`
  if (!fs.existsSync(keyFile) || fs.readFileSync(keyFile, "utf8") !== keyLine) fs.writeFileSync(keyFile, keyLine)

  // Summary: entity counts (stable across re-runs) + what this run changed
  const count = async (entity: string) => (await query.graph({ entity, fields: ["id"] })).data.length
  const counts: Record<string, number> = {}
  for (const e of ["region", "tax_region", "tax_rate", "product_type", "sales_channel", "stock_location", "shipping_profile", "fulfillment_set", "service_zone", "shipping_option", "api_key", "store"]) {
    counts[e] = await count(e)
  }
  logger.info(`[provision] entity counts ${JSON.stringify(counts)}`)
  logger.info(`[provision] publishable key -> ${keyFile} (${key.token.slice(0, 8)}...)`)
  logger.info(`[provision] done: created ${created.length}, updated ${updated.length}`)
}
