/**
 * Keeps the deposit line ("Kaucja za opakowania") of a cart in sync with its items. Runs inside the cart
 * workflows (see src/workflows/hooks/ecomm-deposit.ts), so every Store API cart response already contains it.
 */
import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { DEPOSIT_KIND, DEPOSIT_KIND_META, DEPOSIT_LINE_TITLE, DEPOSIT_PRODUCT_TYPE, planDepositLine, type CartLine } from "./deposit"
import { fromMinor, toMinor } from "./money"

let depositTypeId: string | null = null

async function depositProductTypeId(container: MedusaContainer): Promise<string | null> {
  if (depositTypeId) return depositTypeId
  const [type] = await container.resolve(Modules.PRODUCT).listProductTypes({ value: DEPOSIT_PRODUCT_TYPE })
  depositTypeId = type?.id ?? null
  return depositTypeId
}

/** Returns what changed: "none" | "create" | "update" | "delete". */
export async function syncDepositLine(container: MedusaContainer, cartId: string): Promise<string> {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data: carts } = await query.graph({
    entity: "cart",
    fields: ["id", "completed_at", "items.id", "items.quantity", "items.unit_price", "items.metadata", "items.variant_id"],
    filters: { id: cartId },
  })
  const cart = carts[0]
  if (!cart || cart.completed_at) return "none"
  type Item = { id: string; quantity: unknown; unit_price: unknown; metadata?: unknown; variant_id?: string | null }
  const items = ((cart.items ?? []) as (Item | null)[]).filter((i): i is Item => !!i)
  const variantIds = [...new Set(items.map((i) => i.variant_id).filter((id): id is string => !!id))]
  const variantMeta = new Map<string, Record<string, unknown> | null>()
  if (variantIds.length) {
    const { data: variants } = await query.graph({ entity: "product_variant", fields: ["id", "metadata"], filters: { id: variantIds } })
    for (const v of variants) variantMeta.set(v.id, (v.metadata ?? null) as Record<string, unknown> | null)
  }
  const lines: CartLine[] = items.map((i: Item) => ({
    id: i.id,
    quantity: Number(i.quantity),
    unitPriceMinor: toMinor(i.unit_price),
    metadata: (i.metadata ?? null) as Record<string, unknown> | null,
    variantMetadata: i.variant_id ? variantMeta.get(i.variant_id) ?? null : null,
  }))
  const plan = planDepositLine(lines)
  if (plan.action === "none") return "none"

  const cartModule = container.resolve(Modules.CART)
  if (plan.remove.length) await cartModule.deleteLineItems(plan.remove)
  if (plan.action === "create") {
    await cartModule.addLineItems({
      cart_id: cartId,
      title: DEPOSIT_LINE_TITLE,
      quantity: 1,
      unit_price: fromMinor(plan.amount),
      is_custom_price: true,
      is_tax_inclusive: true,
      is_discountable: false,
      requires_shipping: false,
      product_type_id: (await depositProductTypeId(container)) ?? undefined,
      metadata: { [DEPOSIT_KIND_META]: DEPOSIT_KIND },
    })
  } else if (plan.action === "update") {
    await cartModule.updateLineItems(plan.id, { unit_price: fromMinor(plan.amount), quantity: 1 })
  }
  return plan.action
}
