import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"

/**
 * Medusa copies cart.metadata onto the order (completeCartWorkflow), so ecomm_consents, ecomm_invoice and
 * ecomm_pickup_point_id set by the storefront on the cart are already on the order. This subscriber adds the
 * proof-of-consent timestamp (GDPR / terms) and normalises the NIP to 10 digits.
 */
export default async function ecommOrderPlaced({ event, container }: SubscriberArgs<{ id: string }>) {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data } = await query.graph({ entity: "order", fields: ["id", "metadata", "created_at"], filters: { id: event.data.id } })
  const order = data[0]
  if (!order) return
  const meta = { ...((order.metadata ?? {}) as Record<string, unknown>) }
  let changed = false
  if (meta.ecomm_consents && !meta.ecomm_consent_at) {
    meta.ecomm_consent_at = new Date(order.created_at as unknown as string).toISOString()
    changed = true
  }
  const invoice = meta.ecomm_invoice as { nip?: unknown } | undefined
  if (invoice && typeof invoice === "object" && invoice.nip !== undefined) {
    const nip = String(invoice.nip).replace(/\D/g, "")
    if (nip !== invoice.nip) {
      meta.ecomm_invoice = { ...invoice, nip }
      changed = true
    }
    if (nip.length !== 10) container.resolve("logger").warn(`[ecomm-order] order ${order.id}: NIP "${nip}" is not 10 digits`)
  }
  if (changed) await container.resolve(Modules.ORDER).updateOrders(order.id, { metadata: meta })
}

export const config: SubscriberConfig = { event: "order.placed" }
