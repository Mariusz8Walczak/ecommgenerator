import { model } from "@medusajs/framework/utils"

/** Effective price of a variant in one currency from `recorded_at` until the next snapshot (Omnibus). */
const PriceSnapshot = model
  .define("ecomm_price_snapshot", {
    id: model.id({ prefix: "eps" }).primaryKey(),
    variant_id: model.text(),
    currency_code: model.text(),
    /** Effective (calculated) price in minor units, same tax basis as the stored prices. */
    amount: model.number(),
    recorded_at: model.dateTime(),
  })
  .indexes([{ on: ["variant_id", "currency_code", "recorded_at"] }])

export default PriceSnapshot
