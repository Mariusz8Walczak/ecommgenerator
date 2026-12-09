import type { MedusaContainer } from "@medusajs/framework/types"
import { recordVariantPrices } from "../lib/price-recorder"

/** Hourly safety net for Omnibus: sales that start/end by date (price list starts_at/ends_at) emit no event. */
export default async function ecommPriceSnapshotJob(container: MedusaContainer) {
  const logger = container.resolve("logger")
  const r = await recordVariantPrices(container)
  logger.info(`[ecomm-omnibus] hourly: ${r.variants} variant(s), ${r.snapshots} snapshot(s), ${r.metadataUpdated} lowest-30d update(s)`)
}

export const config = {
  name: "ecomm-price-snapshot",
  schedule: "7 * * * *",
}
