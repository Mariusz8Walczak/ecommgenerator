/**
 * Idempotent demo catalogue (mirror of starters/woocommerce/scripts/seed-demo.php). Run after provision:
 *   pnpm seed:demo        (= medusa exec ./src/scripts/seed-demo.ts)
 * - categories stoly / krzesla / napoje (by handle)
 * - DEMO-STOL: 2490 PLN, sale 1990 PLN (price list "Promocja demo"); demo price history 2490 -> 2290 -> 2490
 *   (backdated snapshots) so Omnibus shows "najniższa cena z 30 dni: 2290 zł"
 * - DEMO-KRZESLO: option "Drewno" (Dąb 890 / Orzech 990)
 * - DEMO-SOK: 19 PLN, VAT 8% (product type), deposit 1.00 PLN (variant metadata ecomm_deposit = 100)
 * - promotion WITAJ10: 10% off the order
 * Products are matched by handle (and SKU), the price list by title, the promotion by code.
 */
import type { ExecArgs } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules, ProductStatus } from "@medusajs/framework/utils"
import {
  createPriceListsWorkflow,
  createProductCategoriesWorkflow,
  createProductOptionsWorkflow,
  createProductsWorkflow,
  createPromotionsWorkflow,
} from "@medusajs/medusa/core-flows"
import { ECOMM_PRICE_HISTORY_MODULE } from "../modules/ecomm-price-history"
import type EcommPriceHistoryService from "../modules/ecomm-price-history/service"
import { DAY_MS } from "../lib/omnibus"
import { recordVariantPrices } from "../lib/price-recorder"
import { loadConfig } from "../lib/store-config"

export default async function seedDemo({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const productModule = container.resolve(Modules.PRODUCT)
  const pricingModule = container.resolve(Modules.PRICING)
  const promotionModule = container.resolve(Modules.PROMOTION)
  const fulfillment = container.resolve(Modules.FULFILLMENT)
  const storeModule = container.resolve(Modules.STORE)
  const history = container.resolve<EcommPriceHistoryService>(ECOMM_PRICE_HISTORY_MODULE)
  const { store: cfg } = loadConfig()
  const currency = cfg.currency.toLowerCase()
  const created: string[] = []
  const done = (what: string) => {
    created.push(what)
    logger.info(`[seed-demo] created: ${what}`)
  }

  const [store] = await storeModule.listStores()
  const channelId = store?.default_sales_channel_id
  const [profile] = await fulfillment.listShippingProfiles({ type: "default" })
  if (!channelId || !profile) throw new Error("Run provision first (no default sales channel / shipping profile).")

  // categories
  const categories: Record<string, string> = {}
  for (const [handle, name] of [["stoly", "Stoły"], ["krzesla", "Krzesła"], ["napoje", "Napoje"]] as const) {
    let [cat] = await productModule.listProductCategories({ handle })
    if (!cat) {
      const { result } = await createProductCategoriesWorkflow(container).run({ input: { product_categories: [{ name, handle, is_active: true }] } })
      cat = result[0]
      done(`category ${handle}`)
    }
    categories[handle] = cat.id
  }

  // Options are global entities, unique by title (Medusa >= 2.16): find or create, then link by id.
  // Every product needs one; single-variant products use Medusa's own "Default option".
  const option = async (title: string, values: string[]) => {
    let [o] = await productModule.listProductOptions({ title })
    if (!o) {
      const { result } = await createProductOptionsWorkflow(container).run({ input: { product_options: [{ title, values }] } })
      o = result[0]
      done(`product option ${title}`)
    }
    return o
  }
  const wood = await option("Drewno", ["Dąb", "Orzech"])
  const def = await option("Default option", ["Default option value"])
  const single = { options: [{ id: def.id }] }
  const defVariant = { options: { "Default option": "Default option value" } }
  const [vat8] = await productModule.listProductTypes({ value: "VAT 8%" })

  const exists = async (handle: string, sku: string) =>
    (await productModule.listProducts({ handle })).length > 0 || (await productModule.listProductVariants({ sku })).length > 0
  const base = {
    status: ProductStatus.PUBLISHED,
    shipping_profile_id: profile.id,
    sales_channels: [{ id: channelId }],
  }
  const price = (amount: number) => [{ amount, currency_code: currency }]

  if (!(await exists("stol-pien-okragly", "DEMO-STOL"))) {
    await createProductsWorkflow(container).run({
      input: {
        products: [
          {
            ...base,
            title: "Stół Pień okrągły",
            handle: "stol-pien-okragly",
            description: "Okrągły stół z litego dębu.",
            category_ids: [categories.stoly],
            ...single,
            variants: [{ ...defVariant, title: "Default variant", sku: "DEMO-STOL", manage_inventory: false, prices: price(2490) }],
          },
        ],
      },
    })
    done("product DEMO-STOL")
  }

  if (!(await exists("krzeslo-luk", "DEMO-KRZESLO"))) {
    await createProductsWorkflow(container).run({
      input: {
        products: [
          {
            ...base,
            title: "Krzesło Łuk",
            handle: "krzeslo-luk",
            category_ids: [categories.krzesla],
            options: [{ id: wood.id }],
            variants: [
              { title: "Dąb", sku: "DEMO-KRZESLO-DAB", manage_inventory: false, options: { Drewno: "Dąb" }, prices: price(890) },
              { title: "Orzech", sku: "DEMO-KRZESLO-ORZECH", manage_inventory: false, options: { Drewno: "Orzech" }, prices: price(990) },
            ],
          },
        ],
      },
    })
    done("product DEMO-KRZESLO")
  }

  if (!(await exists("sok-jablkowy-750", "DEMO-SOK"))) {
    await createProductsWorkflow(container).run({
      input: {
        products: [
          {
            ...base,
            title: "Sok jabłkowy 750 ml",
            handle: "sok-jablkowy-750",
            category_ids: [categories.napoje],
            type_id: vat8?.id,
            ...single,
            variants: [
              { ...defVariant, title: "Default variant", sku: "DEMO-SOK", manage_inventory: false, prices: price(19), metadata: { ecomm_deposit: 100 } },
            ],
          },
        ],
      },
    })
    done("product DEMO-SOK")
  }

  // Omnibus demo: backdated history of the table's regular price, then the sale (price list)
  const [stol] = await productModule.listProductVariants({ sku: "DEMO-STOL" })
  const past = await history.listPriceSnapshots({ variant_id: stol.id, currency_code: currency })
  if (past.length <= 1) {
    if (past.length) await history.deletePriceSnapshots(past.map((p) => p.id))
    const now = Date.now()
    await history.createPriceSnapshots([
      { variant_id: stol.id, currency_code: currency, amount: 249000, recorded_at: new Date(now - 20 * DAY_MS) },
      { variant_id: stol.id, currency_code: currency, amount: 229000, recorded_at: new Date(now - 12 * DAY_MS) },
      { variant_id: stol.id, currency_code: currency, amount: 249000, recorded_at: new Date(now - 6 * DAY_MS) },
    ])
    done("demo price history DEMO-STOL (2490 -> 2290 -> 2490)")
  }
  const saleTitle = "Promocja demo"
  if (!(await pricingModule.listPriceLists()).some((pl) => pl.title === saleTitle)) {
    await createPriceListsWorkflow(container).run({
      input: {
        price_lists_data: [
          {
            title: saleTitle,
            description: "Stół Pień okrągły w promocji (demo Omnibus)", // type defaults to "sale"
            status: "active",
            prices: [{ amount: 1990, currency_code: currency, variant_id: stol.id }],
          },
        ],
      },
    })
    done(`price list "${saleTitle}" (DEMO-STOL 1990)`)
  }

  if (!(await promotionModule.listPromotions({ code: "WITAJ10" })).length) {
    await createPromotionsWorkflow(container).run({
      input: {
        promotionsData: [
          {
            code: "WITAJ10",
            type: "standard",
            status: "active",
            is_automatic: false,
            application_method: { type: "percentage", target_type: "order", value: 10, currency_code: currency },
          },
        ],
      },
    })
    done("promotion WITAJ10 (10%)")
  }

  const r = await recordVariantPrices(container)
  logger.info(`[seed-demo] omnibus: ${r.variants} variant(s), ${r.snapshots} new snapshot(s), ${r.metadataUpdated} lowest-30d update(s)`)
  logger.info(`[seed-demo] done: created ${created.length}`)
}
