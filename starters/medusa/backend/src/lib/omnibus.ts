/**
 * Omnibus (EU 2019/2161, PL "ustawa o informowaniu o cenach"): when a price reduction is announced, the
 * shop shows the lowest price applied in the 30 days before the reduction. Pure logic, unit tested.
 *
 * History = snapshots of the effective (calculated) price of a variant in one currency, each valid from
 * `at` until the next snapshot. The "current" price is the last snapshot.
 */

export interface PricePoint {
  /** Epoch milliseconds when this price took effect. */
  at: number
  /** Effective price in minor units. */
  amount: number
}

export const DAY_MS = 24 * 60 * 60 * 1000
export const OMNIBUS_WINDOW_DAYS = 30

/** Sorted by time, consecutive duplicates merged (a repeated snapshot is not a price change). */
export function normalizeHistory(history: PricePoint[]): PricePoint[] {
  const sorted = [...history].sort((a, b) => a.at - b.at || a.amount - b.amount)
  const out: PricePoint[] = []
  for (const p of sorted) {
    if (out.length && out[out.length - 1].amount === p.amount) continue
    out.push(p)
  }
  return out
}

/** Record a new snapshot only when the effective price differs from the last one. */
export function shouldRecord(history: PricePoint[], amount: number): boolean {
  const h = normalizeHistory(history)
  return h.length === 0 || h[h.length - 1].amount !== amount
}

/**
 * Lowest price in effect at any moment of the `windowDays` before the current price took effect.
 * null when there is no earlier price (new product - nothing to disclose).
 */
export function lowestPriceBeforeCurrent(history: PricePoint[], windowDays = OMNIBUS_WINDOW_DAYS): number | null {
  const h = normalizeHistory(history)
  if (h.length < 2) return null
  const current = h[h.length - 1]
  const from = current.at - windowDays * DAY_MS
  let min: number | null = null
  for (let i = 0; i < h.length - 1; i++) {
    const validUntil = h[i + 1].at
    if (validUntil <= from) continue // ended before the window
    min = min === null ? h[i].amount : Math.min(min, h[i].amount)
  }
  return min
}

/**
 * Snapshots that can be deleted: those that stopped being in effect more than `keepDays` ago.
 * The last snapshot (current price) and anything that overlaps the retention window are kept.
 */
export function prunable<T extends PricePoint>(history: T[], now: number, keepDays = 90): T[] {
  const sorted = [...history].sort((a, b) => a.at - b.at)
  const cut = now - keepDays * DAY_MS
  const out: T[] = []
  for (let i = 0; i < sorted.length - 1; i++) {
    if (sorted[i + 1].at <= cut) out.push(sorted[i])
  }
  return out
}
