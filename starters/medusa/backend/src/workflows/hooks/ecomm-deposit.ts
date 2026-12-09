import { createCartWorkflow, refreshCartItemsWorkflow } from "@medusajs/medusa/core-flows"
import { syncDepositLine } from "../../lib/deposit-sync"

/**
 * Deposits (kaucja) as a custom line item. Every cart mutation in Medusa v2 (add / update / delete item,
 * update cart, add shipping method, transfer) ends in refreshCartItemsWorkflow; this hook runs after items,
 * taxes and promotions are refreshed and before the payment collection amount is re-read, so the payment
 * amount and the Store API response both include the deposit.
 */
refreshCartItemsWorkflow.hooks.beforeRefreshingPaymentCollection(async ({ input }, { container }) => {
  await syncDepositLine(container, input.cart_id)
})

// POST /store/carts with items does not run the refresh workflow.
createCartWorkflow.hooks.cartCreated(async ({ cart }, { container }) => {
  await syncDepositLine(container, cart.id)
})
