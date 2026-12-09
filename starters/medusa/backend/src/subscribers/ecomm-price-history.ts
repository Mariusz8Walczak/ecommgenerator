import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { recordVariantPrices, variantIdsOfProducts } from "../lib/price-recorder"

/**
 * Omnibus: record the effective price after any change that can move it. Variant / product events are
 * targeted; price-list events (sales, B2B lists) re-check all variants - cheap for shop-sized catalogues.
 */
export default async function ecommPriceHistorySubscriber({ event, container }: SubscriberArgs<{ id: string }>) {
  const logger = container.resolve("logger")
  try {
    let variantIds: string[] | undefined
    if (event.name.startsWith("product-variant.")) variantIds = [event.data.id]
    else if (event.name.startsWith("product.")) variantIds = await variantIdsOfProducts(container, [event.data.id])
    if (variantIds && !variantIds.length) return
    const r = await recordVariantPrices(container, { variantIds })
    if (r.snapshots || r.metadataUpdated) {
      logger.info(`[ecomm-omnibus] ${event.name}: ${r.snapshots} price snapshot(s), ${r.metadataUpdated} lowest-30d update(s)`)
    }
  } catch (e) {
    logger.error(`[ecomm-omnibus] ${event.name} failed: ${(e as Error).message}`)
  }
}

export const config: SubscriberConfig = {
  event: [
    "product-variant.created",
    "product-variant.updated",
    "product.created",
    "product.updated",
    "price-list.created",
    "price-list.updated",
    "price-list.deleted",
    "price-list.prices_added",
    "price-list.prices_updated",
    "price-list.prices_removed",
  ],
}
