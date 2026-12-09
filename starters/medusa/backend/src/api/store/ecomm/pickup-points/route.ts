import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils"
import { searchInpost } from "../../../../lib/inpost"

/**
 * GET /store/ecomm/pickup-points?shipping_option_id=<id>&q=<locker code | postcode | city>
 * (header x-publishable-api-key) -> { pickup_points: [{ id, name, street, postcode, city, description?, open_247 }] }
 * Option without pickup points -> []; unknown option -> 404; carrier API down -> 502.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const optionId = typeof req.query.shipping_option_id === "string" ? req.query.shipping_option_id : ""
  const q = typeof req.query.q === "string" ? req.query.q : ""
  if (!optionId) throw new MedusaError(MedusaError.Types.INVALID_DATA, "shipping_option_id is required")
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const { data } = await query.graph({ entity: "shipping_option", fields: ["id", "metadata"], filters: { id: optionId } })
  if (!data[0]) throw new MedusaError(MedusaError.Types.NOT_FOUND, `Shipping option ${optionId} not found`)
  const meta = (data[0].metadata ?? {}) as Record<string, unknown>
  const requires = meta.ecomm_requires_pickup_point === true || meta.ecomm_requires_pickup_point === "true"
  if (!requires || meta.ecomm_pickup_point_provider !== "inpost") {
    res.json({ pickup_points: [] })
    return
  }
  try {
    res.json({ pickup_points: (await searchInpost(q)).slice(0, 25) })
  } catch (e) {
    req.scope.resolve("logger").warn(`[ecomm-pickup-points] ${(e as Error).message}`)
    res.status(502).json({ type: "unavailable", message: "Pickup points service unavailable" })
  }
}
