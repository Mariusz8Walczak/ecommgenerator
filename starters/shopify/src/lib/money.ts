/**
 * Money helpers. Shopify's Admin API takes and returns money as decimal strings in major units ("19.99");
 * our `ecomm.*` metafields and the storefront's Money type use integer minor units (grosze).
 */

const DECIMAL = /^-?\d+(\.\d+)?$/;

/** Major-unit amount (number or decimal string; a decimal comma is accepted) -> integer minor units, half-up. */
export function toMinor(amount: unknown, decimals = 2): number {
  const s = typeof amount === "number" ? amount.toFixed(decimals + 2) : String(amount ?? "").trim().replace(",", ".");
  if (!DECIMAL.test(s)) throw new Error(`Not a decimal amount: ${String(amount)}`);
  const neg = s.startsWith("-");
  const [int, frac = ""] = (neg ? s.slice(1) : s).split(".");
  const padded = (frac + "0".repeat(decimals + 1)).slice(0, decimals + 1);
  let minor = Number(int) * 10 ** decimals + Number(padded.slice(0, decimals) || "0");
  if (Number(padded[decimals]) >= 5) minor += 1;
  return neg ? -minor : minor;
}

/** Integer minor units -> Shopify Money/Decimal string ("19.90"). */
export function toDecimal(minor: number, decimals = 2): string {
  const neg = minor < 0;
  const abs = Math.abs(Math.trunc(minor));
  const s = String(abs).padStart(decimals + 1, "0");
  return `${neg ? "-" : ""}${s.slice(0, s.length - decimals)}.${s.slice(s.length - decimals)}`;
}

/** Strict parser for `ecomm.*` minor-unit values: a non-negative integer or a string of digits, else null. */
export function parseMinor(value: unknown): number | null {
  if (typeof value === "number") return Number.isInteger(value) && value >= 0 ? value : null;
  if (typeof value === "string" && /^\d+$/.test(value.trim())) return Number(value.trim());
  return null;
}
