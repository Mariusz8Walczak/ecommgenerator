/**
 * Money helpers shared by provisioning, the Omnibus recorder and the deposit line.
 * Medusa v2 stores amounts in major units (e.g. 19.99 PLN = 19.99); our `ecomm_*` contract uses
 * integer minor units (grosze), like the storefront's `Money` type. Pure functions - unit tested.
 */

const DECIMAL = /^-?\d+(\.\d+)?$/

/** Major-unit amount (number, numeric string or BigNumber-like `{ numeric }`) -> integer minor units. */
export function toMinor(amount: unknown, decimals = 2): number {
  let raw: unknown = amount
  if (raw && typeof raw === "object" && "numeric" in (raw as Record<string, unknown>)) {
    raw = (raw as { numeric: unknown }).numeric
  }
  const s = typeof raw === "number" ? raw.toFixed(decimals + 2) : String(raw ?? "").trim()
  if (!DECIMAL.test(s)) {
    throw new Error(`Not a decimal amount: ${String(amount)}`)
  }
  const neg = s.startsWith("-")
  const [int, frac = ""] = (neg ? s.slice(1) : s).split(".")
  const padded = (frac + "0".repeat(decimals + 1)).slice(0, decimals + 1)
  // round half up on the first dropped digit
  let minor = Number(int) * 10 ** decimals + Number(padded.slice(0, decimals) || "0")
  if (Number(padded[decimals]) >= 5) minor += 1
  return neg ? -minor : minor
}

/** Integer minor units -> major-unit number for Medusa APIs (2 decimals). */
export function fromMinor(minor: number, decimals = 2): number {
  return Number((minor / 10 ** decimals).toFixed(decimals))
}

/**
 * Strict parser for `ecomm_*` minor-unit metadata: a non-negative integer or a string of digits.
 * Anything else (decimals, text, negative) -> null, so a typo in the admin never charges a wrong amount.
 */
export function parseMinor(value: unknown): number | null {
  if (typeof value === "number") return Number.isInteger(value) && value >= 0 ? value : null
  if (typeof value === "string" && /^\d+$/.test(value.trim())) return Number(value.trim())
  return null
}
