/**
 * Omnibus price recorder: snapshots the effective (calculated) price of variants in the store's default
 * region and keeps `variant.metadata.ecomm_lowest_price_30d` (integer minor units) up to date.
 *
 * Called by: the subscriber on product / variant / price-list events, the hourly job (sales that start or
 * end by date emit no event) and seed scripts. Idempotent: a snapshot is written only when the price changed,
 * metadata only when the computed value changed (so the variant.updated event it emits ends the loop).
 */
import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { ECOMM_PRICE_HISTORY_MODULE } from "../modules/ecomm-price-history"
import type EcommPriceHistoryService from "../modules/ecomm-price-history/service"
import { toMinor } from "./money"
import { lowestPriceBeforeCurrent, prunable, shouldRecord, type PricePoint } from "./omnibus"

export const LOWEST_PRICE_META = "ecomm_lowest_price_30d"
const BATCH = 200

export interface RecordResult {
  variants: number
  snapshots: number
  metadataUpdated: number
}

async function pricingContext(container: MedusaContainer): Promise<{ region_id: string; currency_code: string } | null> {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data: stores } = await query.graph({ entity: "store", fields: ["id", "default_region_id"] })
  const regionId = stores[0]?.default_region_id
  if (!regionId) return null
  const { data: regions } = await query.graph({ entity: "region", fields: ["id", "currency_code"], filters: { id: regionId } })
  return regions[0] ? { region_id: regions[0].id, currency_code: regions[0].currency_code } : null
}

/** Record prices for the given variants (all variants when omitted). */
export async function recordVariantPrices(
  container: MedusaContainer,
  opts: { variantIds?: string[]; now?: Date } = {}
): Promise<RecordResult> {
  const result: RecordResult = { variants: 0, snapshots: 0, metadataUpdated: 0 }
  const ctx = await pricingContext(container)
  if (!ctx) return result
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const pricing = container.resolve(Modules.PRICING)
  const products = container.resolve(Modules.PRODUCT)
  const history = container.resolve<EcommPriceHistoryService>(ECOMM_PRICE_HISTORY_MODULE)
  const now = opts.now ?? new Date()

  for (let skip = 0; ; skip += BATCH) {
    const ids = opts.variantIds?.slice(skip, skip + BATCH)
    if (opts.variantIds && !ids?.length) break
    const { data: variants } = await query.graph({
      entity: "product_variant",
      fields: ["id", "metadata", "price_set.id"],
      filters: ids ? { id: ids } : {},
      pagination: ids ? undefined : { skip, take: BATCH, order: { id: "ASC" } },
    })
    if (!variants.length) break
    const priced = variants.filter((v) => v.price_set?.id)
    const calculated = priced.length
      ? await pricing.calculatePrices(
          { id: priced.map((v) => v.price_set!.id) },
          { context: { currency_code: ctx.currency_code, region_id: ctx.region_id } }
        )
      : []
    const byPriceSet = new Map(calculated.map((c) => [c.id, c]))
    const variantIds = priced.map((v) => v.id)
    const snapshots = variantIds.length
      ? await history.listPriceSnapshots({ variant_id: variantIds, currency_code: ctx.currency_code }, { order: { recorded_at: "ASC" } })
      : []
    const byVariant = new Map<string, (PricePoint & { id: string })[]>()
    for (const s of snapshots) {
      const list = byVariant.get(s.variant_id) ?? []
      list.push({ id: s.id, at: new Date(s.recorded_at).getTime(), amount: Number(s.amount) })
      byVariant.set(s.variant_id, list)
    }

    for (const v of priced) {
      result.variants++
      const price = byPriceSet.get(v.price_set!.id)
      if (price?.calculated_amount === null || price?.calculated_amount === undefined) continue
      const amount = toMinor(price.calculated_amount)
      const points = byVariant.get(v.id) ?? []
      if (shouldRecord(points, amount)) {
        const created = await history.createPriceSnapshots({
          variant_id: v.id,
          currency_code: ctx.currency_code,
          amount,
          recorded_at: now,
        })
        points.push({ id: created.id, at: now.getTime(), amount })
        result.snapshots++
      }
      const old = prunable(points, now.getTime())
      if (old.length) await history.deletePriceSnapshots(old.map((p) => p.id))

      const lowest = lowestPriceBeforeCurrent(points)
      const meta = (v.metadata ?? {}) as Record<string, unknown>
      const currentMeta = meta[LOWEST_PRICE_META] ?? null
      if (currentMeta !== lowest) {
        const next = { ...meta }
        if (lowest === null) delete next[LOWEST_PRICE_META]
        else next[LOWEST_PRICE_META] = lowest
        await products.updateProductVariants(v.id, { metadata: next })
        result.metadataUpdated++
      }
    }
    if (ids === undefined && variants.length < BATCH) break
  }
  return result
}

/** Variant ids of the given products. */
export async function variantIdsOfProducts(container: MedusaContainer, productIds: string[]): Promise<string[]> {
  if (!productIds.length) return []
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data } = await query.graph({ entity: "product_variant", fields: ["id"], filters: { product_id: productIds } })
  return data.map((v) => v.id)
}
