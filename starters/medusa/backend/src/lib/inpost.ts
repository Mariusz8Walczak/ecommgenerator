/**
 * InPost parcel lockers (Points API, ShipX). Search text: locker code, postcode (nearest) or city.
 * Mirrors starters/woocommerce/mu-plugins/ecomm-inpost.php. Query building + mapping are pure (unit tested).
 */

export interface PickupPoint {
  id: string
  name: string
  street: string
  postcode: string
  city: string
  description?: string
  open_247: boolean
}

const PROD = "https://api-shipx-pl.easypack24.net/v1/points"
const SANDBOX = "https://sandbox-api-shipx-pl.easypack24.net/v1/points"

export function pointsUrl(env: NodeJS.ProcessEnv = process.env): string {
  if (env.INPOST_POINTS_API) return env.INPOST_POINTS_API
  return env.INPOST_SANDBOX === "1" ? SANDBOX : PROD
}

export function isLockerCode(text: string): boolean {
  return /^[A-Z]{3}\d{2,3}[A-Z]{0,3}$/i.test(text) || /^POP-[A-Z]{3}\d+$/i.test(text)
}

function titleCase(s: string): string {
  return s.toLocaleLowerCase("pl-PL").replace(/(^|[\s-])(\p{L})/gu, (_m, sep: string, ch: string) => sep + ch.toLocaleUpperCase("pl-PL"))
}

/** Query string params for the Points API; null for empty text (no request). */
export function inpostQuery(raw: string): Record<string, string> | null {
  const text = raw.trim().replace(/\s+/g, " ")
  if (!text) return null
  const q: Record<string, string> = { type: "parcel_locker", functions: "parcel_collect", per_page: "15" }
  const pc = /^(\d{2})-?(\d{3})$/.exec(text)
  if (isLockerCode(text)) q.name = text.toUpperCase()
  else if (pc) Object.assign(q, { relative_post_code: `${pc[1]}-${pc[2]}`, max_distance: "10000", limit: "15" })
  else Object.assign(q, { city: titleCase(text), sort_by: "name" })
  return q
}

interface InpostItem {
  name?: string
  status?: string
  display_name?: string
  location_description?: string
  location_247?: boolean
  address?: { line1?: string }
  address_details?: { street?: string; building_number?: string; post_code?: string; city?: string }
}

export function mapInpostPoint(p: InpostItem): PickupPoint {
  const d = p.address_details ?? {}
  const street = `${d.street ?? ""} ${d.building_number ?? ""}`.trim() || (p.address?.line1 ?? "")
  const out: PickupPoint = {
    id: String(p.name),
    name: p.display_name ? p.display_name.replace(/^InPost\s+/u, "") : `Paczkomat ${p.name}`,
    street,
    postcode: d.post_code ?? "",
    city: d.city ?? "",
    open_247: !!p.location_247,
  }
  if (p.location_description) out.description = p.location_description
  return out
}

export function mapInpostResponse(body: unknown): PickupPoint[] {
  const items = (body as { items?: unknown })?.items
  if (!Array.isArray(items)) throw new Error("InPost points API: unexpected response")
  return (items as InpostItem[]).filter((p) => p?.name && (!p.status || p.status === "Operating")).map(mapInpostPoint)
}

const cache = new Map<string, { at: number; points: PickupPoint[] }>()
const TTL_MS = 60 * 60 * 1000

export async function searchInpost(text: string): Promise<PickupPoint[]> {
  const q = inpostQuery(text)
  if (!q) return []
  const url = `${pointsUrl()}?${new URLSearchParams(q).toString()}`
  const hit = cache.get(url)
  if (hit && Date.now() - hit.at < TTL_MS) return hit.points
  const headers: Record<string, string> = { Accept: "application/json" }
  if (process.env.INPOST_API_TOKEN) headers.Authorization = `Bearer ${process.env.INPOST_API_TOKEN}`
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(8000) })
  if (!res.ok) throw new Error(`InPost points API answered ${res.status}`)
  const points = mapInpostResponse(await res.json())
  cache.set(url, { at: Date.now(), points })
  return points
}
