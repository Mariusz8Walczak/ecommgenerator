/**
 * Returnable-container deposits ("kaucja"): variants carry `metadata.ecomm_deposit` (integer minor units
 * per item); the cart gets one custom line item "Kaucja za opakowania" with the sum. Pure logic, unit tested.
 */
import { parseMinor } from "./money"

export const DEPOSIT_META = "ecomm_deposit"
export const DEPOSIT_KIND_META = "ecomm_kind"
export const DEPOSIT_KIND = "deposit"
export const DEPOSIT_LINE_TITLE = "Kaucja za opakowania"
/** Product type that carries the 0% "outside VAT" tax rate; set as product_type_id on the deposit line. */
export const DEPOSIT_PRODUCT_TYPE = "Kaucja (poza VAT)"
export const DEPOSIT_TAX_CODE = "ecomm-deposit"

export interface CartLine {
  id: string
  quantity: number
  /** unit_price in minor units */
  unitPriceMinor: number
  metadata?: Record<string, unknown> | null
  variantMetadata?: Record<string, unknown> | null
}

export function isDepositLine(line: Pick<CartLine, "metadata">): boolean {
  return line.metadata?.[DEPOSIT_KIND_META] === DEPOSIT_KIND
}

/** Deposit per item of a variant, minor units; 0 when absent or invalid. */
export function variantDeposit(variantMetadata: Record<string, unknown> | null | undefined): number {
  return parseMinor(variantMetadata?.[DEPOSIT_META]) ?? 0
}

export function depositTotal(lines: CartLine[]): number {
  return lines.filter((l) => !isDepositLine(l)).reduce((s, l) => s + variantDeposit(l.variantMetadata) * l.quantity, 0)
}

export type DepositPlan =
  | { action: "none" }
  | { action: "create"; amount: number; remove: string[] }
  | { action: "update"; id: string; amount: number; remove: string[] }
  | { action: "delete"; remove: string[] }

/**
 * What to do with deposit lines so the cart holds exactly one line (qty 1, unit = total) when total > 0,
 * and none otherwise. Extra or tampered lines (wrong quantity) are fixed or removed.
 */
export function planDepositLine(lines: CartLine[]): DepositPlan {
  const total = depositTotal(lines)
  const existing = lines.filter(isDepositLine).sort((a, b) => a.id.localeCompare(b.id))
  if (total === 0) return existing.length ? { action: "delete", remove: existing.map((l) => l.id) } : { action: "none" }
  if (existing.length === 0) return { action: "create", amount: total, remove: [] }
  const [keep, ...extra] = existing
  const remove = extra.map((l) => l.id)
  if (keep.unitPriceMinor === total && keep.quantity === 1 && remove.length === 0) return { action: "none" }
  return { action: "update", id: keep.id, amount: total, remove }
}
