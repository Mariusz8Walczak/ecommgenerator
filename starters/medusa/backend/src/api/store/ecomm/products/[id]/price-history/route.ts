import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils"
import { ECOMM_PRICE_HISTORY_MODULE } from "../../../../../../modules/ecomm-price-history"
import type EcommPriceHistoryService from "../../../../../../modules/ecomm-price-history/service"
import { DAY_MS, lowestPriceBeforeCurrent, normalizeHistory, OMNIBUS_WINDOW_DAYS } from "../../../../../../lib/omnibus"

/**
 * GET /store/ecomm/products/:id/price-history  (header x-publishable-api-key)
 * Omnibus details per variant, amounts in integer minor units. Contract: docs/reference/medusa-store-api-extensions.md
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const salesChannelIds = (req as unknown as { publishable_key_context?: { sales_channel_ids?: string[] } }).publishable_key_context?.sales_channel_ids ?? []
  const { data: products } = await query.graph({
    entity: "product",
    fields: ["id", "status", "sales_channels.id", "variants.id", "variants.sku", "variants.metadata"],
    filters: { id: req.params.id },
  })
  const product = products[0]
  const visible =
    product &&
    product.status === "published" &&
    ((product.sales_channels ?? []) as ({ id: string } | null)[]).some((sc) => !!sc && salesChannelIds.includes(sc.id))
  if (!visible) throw new MedusaError(MedusaError.Types.NOT_FOUND, `Product with id: ${req.params.id} was not found`)

  const { data: stores } = await query.graph({ entity: "store", fields: ["default_region_id"] })
  const regionId = stores[0]?.default_region_id
  const { data: regions } = regionId ? await query.graph({ entity: "region", fields: ["currency_code"], filters: { id: regionId } }) : { data: [] }
  const currency: string | null = regions[0]?.currency_code ?? null
  type Variant = { id: string; sku?: string | null }
  const variants = ((product.variants ?? []) as (Variant | null)[]).filter((v): v is Variant => !!v)
  const history = req.scope.resolve<EcommPriceHistoryService>(ECOMM_PRICE_HISTORY_MODULE)
  const snapshots = currency && variants.length
    ? await history.listPriceSnapshots({ variant_id: variants.map((v) => v.id), currency_code: currency }, { order: { recorded_at: "ASC" } })
    : []

  res.json({
    product_id: product.id,
    currency_code: currency,
    window_days: OMNIBUS_WINDOW_DAYS,
    variants: variants.map((v) => {
      const points = normalizeHistory(
        snapshots.filter((s) => s.variant_id === v.id).map((s) => ({ at: new Date(s.recorded_at).getTime(), amount: Number(s.amount) }))
      )
      const current = points[points.length - 1]
      const from = current ? current.at - OMNIBUS_WINDOW_DAYS * DAY_MS : 0
      // prices in effect inside the window (+ the current one)
      const inWindow = points.filter((p, i) => i === points.length - 1 || points[i + 1].at > from)
      return {
        variant_id: v.id,
        sku: v.sku ?? null,
        current_price: current?.amount ?? null,
        current_since: current ? new Date(current.at).toISOString() : null,
        lowest_price_30d: lowestPriceBeforeCurrent(points),
        history: inWindow.map((p) => ({ amount: p.amount, from: new Date(p.at).toISOString() })),
      }
    }),
  })
}
