/**
 * In-memory fake of the Shopify Admin GraphQL API (2026-10) for tests and local end-to-end runs. NOT shipped to shops.
 *
 * It answers the backend's named operations (src/lib/ops.ts) with the response shapes the real API returns for those
 * selections, and models the semantics the scripts rely on: productSet upsert by handle with list replacement of
 * variants, TAKEN errors for duplicate definitions/handles, metafield type validation, case-insensitive discount codes,
 * publications, market-driven vs profile shipping, the access-token header, the client credentials grant, and the
 * cost/throttle extension (optionally THROTTLED responses). The operation documents and the variables the scripts send
 * are validated against the real published schema separately (see starters/shopify/README.md).
 */
import { createServer, type Server } from "node:http";
import type { FetchLike } from "../src/lib/admin.ts";
import { operationName } from "../src/lib/ops.ts";

export interface FakeOptions {
  accessToken?: string;
  clientId?: string;
  clientSecret?: string;
  shopName?: string;
  country?: string;
  currency?: string;
  taxesIncluded?: boolean;
  weightUnit?: string;
  marketDrivenShipping?: boolean;
  /** The app has its own sales-channel publication (true for apps with Storefront API scopes). */
  appPublication?: boolean;
  /** Scopes the token lacks (e.g. read_locations): matching fields answer ACCESS_DENIED like Shopify. */
  deniedScopes?: string[];
  /** Answer the first N GraphQL requests with THROTTLED. */
  throttleFirst?: number;
}

type Json = Record<string, unknown>;
interface Variant {
  id: string;
  sku: string | null;
  price: string;
  compareAtPrice: string | null;
  taxable: boolean;
  tracked: boolean;
  quantity: number;
  weight: { unit: string; value: number } | null;
  selectedOptions: { name: string; value: string }[];
  position: number;
}
interface Product {
  id: string;
  handle: string;
  title: string;
  descriptionHtml: string;
  vendor: string;
  productType: string;
  tags: string[];
  status: string;
  options: { name: string; position: number; values: string[] }[];
  variants: Variant[];
  media: { url: string; alt: string }[];
}
type Money = { amount: string; currencyCode: string };
interface FlatOption {
  id: string;
  name: string;
  currency: string;
  isActive: boolean;
  free: Money | null;
  groups: { id: string; price: Money }[];
}
interface Market {
  id: string;
  handle: string;
  name: string;
  status: string;
  currency: string;
  countries: string[];
  shipping: { isEnabled: boolean; options: FlatOption[] } | null;
}
interface ProfileMethod {
  id: string;
  rateId: string;
  name: string;
  active: boolean;
  price: Money;
  conditions: { operator: string; amount: string; currencyCode: string }[];
}
interface Zone {
  id: string;
  name: string;
  countries: string[];
  methods: ProfileMethod[];
}

const COST = 10;
const money = (v: unknown): string => Number(v).toFixed(2);
const userError = (field: string[], message: string, code?: string) => ({ field, message, ...(code ? { code } : {}) });

export class FakeShopifyAdmin {
  readonly opts: Required<FakeOptions>;
  readonly calls: { op: string; query: string; variables: Json }[] = [];
  private seq = 1000;
  private throttleLeft: number;
  shop: { name: string; currencyCode: string; taxesIncluded: boolean; weightUnit: string; marketDrivenShipping: boolean };
  publicationId: string | null;
  readonly onlineStoreId: string;
  locations: { id: string; name: string; isPrimary: boolean; isActive: boolean; fulfillsOnlineOrders: boolean; pickup: { pickupTime: string; instructions: string } | null }[];
  definitions: { id: string; ownerType: string; namespace: string; key: string; type: string; storefront: string }[] = [];
  markets: Market[] = [];
  profile: { id: string; groupId: string; zones: Zone[] };
  pages: { id: string; handle: string; title: string; body: string; isPublished: boolean }[] = [];
  discounts: { id: string; code: string; input: Json }[] = [];
  tokens: { id: string; title: string; accessToken: string }[] = [];
  products: Product[] = [];
  collections: { id: string; handle: string; title: string; productIds: Set<string> }[] = [];
  published = new Set<string>();
  metafields = new Map<string, { type: string; value: string }>();

  constructor(options: FakeOptions = {}) {
    this.opts = {
      accessToken: "shpat_fake",
      clientId: "fake-client",
      clientSecret: "fake-secret",
      shopName: "Fake Store",
      country: "US",
      currency: "USD",
      taxesIncluded: false,
      weightUnit: "POUNDS",
      marketDrivenShipping: false,
      appPublication: true,
      throttleFirst: 0,
      deniedScopes: [],
      ...options,
    };
    this.throttleLeft = this.opts.throttleFirst;
    this.shop = { name: this.opts.shopName, currencyCode: this.opts.currency, taxesIncluded: this.opts.taxesIncluded, weightUnit: this.opts.weightUnit, marketDrivenShipping: this.opts.marketDrivenShipping };
    this.publicationId = this.opts.appPublication ? this.gid("Publication") : null;
    this.onlineStoreId = this.gid("Publication");
    this.locations = [{ id: this.gid("Location"), name: "Warehouse", isPrimary: true, isActive: true, fulfillsOnlineOrders: true, pickup: null }];
    // A new store: a primary market for its own country (handle differs from ours) and a wide "International" market.
    this.markets.push({ id: this.gid("Market"), handle: "home", name: this.opts.country, status: "ACTIVE", currency: this.opts.currency, countries: [this.opts.country], shipping: null });
    this.markets.push({ id: this.gid("Market"), handle: "international", name: "International", status: "ACTIVE", currency: this.opts.currency, countries: ["CZ", "DE", "FR", "GB", "US"].filter((c) => c !== this.opts.country), shipping: null });
    this.profile = { id: this.gid("DeliveryProfile"), groupId: this.gid("DeliveryLocationGroup"), zones: [] };
  }

  private gid(type: string): string {
    return `gid://shopify/${type}/${++this.seq}`;
  }

  /** fetch-compatible entry point for AdminClient (no sockets). */
  readonly fetch: FetchLike = async (url, init) => {
    const { status, body, headers } = this.handleHttp(url, init.method, init.headers, init.body);
    return {
      ok: status >= 200 && status < 300,
      status,
      headers: { get: (n: string) => headers[n.toLowerCase()] ?? null },
      json: async () => JSON.parse(body) as unknown,
      text: async () => body,
    };
  };

  handleHttp(url: string, method: string, headers: Record<string, string>, body: string): { status: number; body: string; headers: Record<string, string> } {
    const path = new URL(url, "http://fake").pathname;
    const h = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
    if (method !== "POST") return { status: 405, body: "method not allowed", headers: {} };
    if (path === "/admin/oauth/access_token") {
      const p = new URLSearchParams(body);
      if (p.get("grant_type") !== "client_credentials" || p.get("client_id") !== this.opts.clientId || p.get("client_secret") !== this.opts.clientSecret) {
        return { status: 400, body: JSON.stringify({ error: "invalid_client" }), headers: {} };
      }
      return { status: 200, body: JSON.stringify({ access_token: this.opts.accessToken, scope: "write_products", expires_in: 86399 }), headers: {} };
    }
    if (!/^\/admin\/api\/\d{4}-\d{2}\/graphql\.json$/.test(path)) return { status: 404, body: "not found", headers: {} };
    if (h["x-shopify-access-token"] !== this.opts.accessToken) {
      return { status: 401, body: JSON.stringify({ errors: "[API] Invalid API key or access token (unrecognized login or wrong password)" }), headers: {} };
    }
    const req = JSON.parse(body) as { query: string; variables?: Json };
    return { status: 200, body: JSON.stringify(this.graphql(req.query, req.variables ?? {})), headers: { "content-type": "application/json" } };
  }

  graphql(query: string, variables: Json): Json {
    if (this.throttleLeft > 0) {
      this.throttleLeft--;
      return {
        errors: [{ message: "Throttled", extensions: { code: "THROTTLED", documentation: "https://shopify.dev/api/usage/rate-limits" } }],
        extensions: { cost: { requestedQueryCost: COST, actualQueryCost: null, throttleStatus: { maximumAvailable: 2000, currentlyAvailable: 0, restoreRate: 100 } } },
      };
    }
    const op = operationName(query);
    this.calls.push({ op, query, variables: structuredClone(variables) });
    const handler = (this as unknown as Record<string, ((v: Json) => Json) | undefined>)[`op${op}`];
    if (!handler) return { errors: [{ message: `Fake does not implement ${op}` }] };
    if (op === "EcommLocations" && this.opts.deniedScopes?.includes("read_locations")) {
      return { errors: [{ message: "Access denied for name field. Required access: `read_locations` access scope.", extensions: { code: "ACCESS_DENIED" } }] };
    }
    return { data: handler.call(this, variables), extensions: { cost: { requestedQueryCost: COST, actualQueryCost: COST, throttleStatus: { maximumAvailable: 2000, currentlyAvailable: 2000 - COST, restoreRate: 100 } } } };
  }

  /** Real HTTP server (for running the scripts end to end with SHOPIFY_ADMIN_API_URL). */
  listen(port = 0): Promise<{ server: Server; url: string }> {
    const server = createServer((req, res) => {
      let body = "";
      req.on("data", (c: Buffer) => (body += c.toString("utf8")));
      req.on("end", () => {
        const r = this.handleHttp(req.url ?? "/", req.method ?? "GET", req.headers as Record<string, string>, body);
        res.writeHead(r.status, { "content-type": "application/json", ...r.headers });
        res.end(r.body);
      });
    });
    return new Promise((resolve) =>
      server.listen(port, "127.0.0.1", () => {
        const addr = server.address();
        const p = typeof addr === "object" && addr ? addr.port : port;
        resolve({ server, url: `http://127.0.0.1:${p}/admin/api/2026-10/graphql.json` });
      }),
    );
  }

  // ---- views -------------------------------------------------------------------------------------------------

  private metafieldValue(ownerId: string, key: string): { value: string } | null {
    const m = this.metafields.get(`${ownerId}|ecomm|${key}`);
    return m ? { value: m.value } : null;
  }

  private productView(p: Product, v: Json): Json {
    const out: Json = {
      id: p.id,
      handle: p.handle,
      title: p.title,
      descriptionHtml: p.descriptionHtml,
      vendor: p.vendor,
      productType: p.productType,
      tags: [...p.tags].sort(),
      status: p.status,
      options: p.options.map((o) => ({ name: o.name, position: o.position, optionValues: o.values.map((name) => ({ name })) })),
      mediaCount: { count: p.media.length },
      collections: { nodes: this.collections.filter((c) => c.productIds.has(p.id)).map((c) => ({ handle: c.handle })) },
      variants: {
        nodes: [...p.variants]
          .sort((a, b) => a.position - b.position)
          .map((x) => ({
            id: x.id,
            sku: x.sku,
            price: x.price,
            compareAtPrice: x.compareAtPrice,
            taxable: x.taxable,
            inventoryQuantity: x.quantity,
            selectedOptions: x.selectedOptions,
            inventoryItem: { tracked: x.tracked, measurement: { weight: x.weight } },
            deposit: this.metafieldValue(x.id, "deposit"),
            lowest: this.metafieldValue(x.id, "lowest_price_30d"),
            history: this.metafieldValue(x.id, "price_history"),
          })),
      },
    };
    if (v["withPublication"]) out["publishedOnPublication"] = this.published.has(`${p.id}|${String(v["publicationId"])}`);
    return out;
  }

  private marketView(m: Market): Json {
    return {
      id: m.id,
      handle: m.handle,
      name: m.name,
      status: m.status,
      currencySettings: { baseCurrency: { currencyCode: m.currency }, localCurrencies: false },
      conditions: { regionsCondition: { regions: { nodes: m.countries.map((code) => ({ code })) } } },
    };
  }

  // ---- operations (names from src/lib/ops.ts) ------------------------------------------------------------------

  opEcommShop(): Json {
    return {
      shop: {
        name: this.shop.name,
        myshopifyDomain: "fake-store.myshopify.com",
        currencyCode: this.shop.currencyCode,
        taxesIncluded: this.shop.taxesIncluded,
        weightUnit: this.shop.weightUnit,
        features: { marketDrivenShipping: this.shop.marketDrivenShipping },
      },
      currentAppInstallation: { publication: this.publicationId ? { id: this.publicationId, name: "Ecomm app" } : null },
      publications: { nodes: [...(this.publicationId ? [{ id: this.publicationId, name: "Ecomm app" }] : []), { id: this.onlineStoreId, name: "Online Store" }] },
    };
  }

  opEcommLocations(): Json {
    return { locations: { nodes: this.locations.map((l) => ({ id: l.id, name: l.name, isPrimary: l.isPrimary, isActive: l.isActive, fulfillsOnlineOrders: l.fulfillsOnlineOrders, localPickupSettingsV2: l.pickup })) } };
  }

  opEcommLocationIds(): Json {
    return { deliveryProfiles: { nodes: [{ default: true, profileLocationGroups: [{ locationGroup: { locations: { nodes: this.locations.map((l) => ({ id: l.id })) } } }] }] } };
  }

  opEcommMetafieldDefinitions(v: Json): Json {
    return {
      metafieldDefinitions: {
        nodes: this.definitions
          .filter((d) => d.ownerType === v["ownerType"] && d.namespace === v["namespace"])
          .map((d) => ({ id: d.id, key: d.key, namespace: d.namespace, type: { name: d.type }, access: { storefront: d.storefront } })),
      },
    };
  }

  opEcommMetafieldDefinitionCreate(v: Json): Json {
    const d = v["definition"] as Json;
    if (this.definitions.some((x) => x.ownerType === d["ownerType"] && x.namespace === d["namespace"] && x.key === d["key"])) {
      return { metafieldDefinitionCreate: { createdDefinition: null, userErrors: [userError(["definition", "key"], "Key is in use for Product variant metafields on the 'ecomm' namespace.", "TAKEN")] } };
    }
    const def = {
      id: this.gid("MetafieldDefinition"),
      ownerType: String(d["ownerType"]),
      namespace: String(d["namespace"]),
      key: String(d["key"]),
      type: String(d["type"]),
      storefront: String((d["access"] as Json | undefined)?.["storefront"] ?? "NONE"),
    };
    this.definitions.push(def);
    return { metafieldDefinitionCreate: { createdDefinition: { id: def.id, key: def.key, namespace: def.namespace }, userErrors: [] } };
  }

  opEcommMetafieldDefinitionUpdate(v: Json): Json {
    const d = v["definition"] as Json;
    const def = this.definitions.find((x) => x.ownerType === d["ownerType"] && x.namespace === d["namespace"] && x.key === d["key"]);
    if (!def) return { metafieldDefinitionUpdate: { updatedDefinition: null, userErrors: [userError(["definition"], "Definition not found.", "NOT_FOUND")] } };
    const st = (d["access"] as Json | undefined)?.["storefront"];
    if (st) def.storefront = String(st);
    return { metafieldDefinitionUpdate: { updatedDefinition: { id: def.id, key: def.key, namespace: def.namespace }, userErrors: [] } };
  }

  opEcommMarkets(): Json {
    return { markets: { nodes: this.markets.map((m) => this.marketView(m)) } };
  }

  opEcommMarketCreate(v: Json): Json {
    const i = v["input"] as Json;
    const handle = String(i["handle"] ?? String(i["name"]).toLowerCase());
    if (this.markets.some((m) => m.handle === handle)) return { marketCreate: { market: null, userErrors: [userError(["input", "handle"], "Handle has already been taken", "TAKEN")] } };
    const regions = (((i["conditions"] as Json)["regionsCondition"] as Json)["regions"] as Json[]).map((r) => String(r["countryCode"]));
    const cur = String((i["currencySettings"] as Json | undefined)?.["baseCurrency"] ?? this.shop.currencyCode);
    // A country belongs to one region market: it moves out of wider markets.
    for (const m of this.markets) m.countries = m.countries.filter((c) => !regions.includes(c));
    const m: Market = { id: this.gid("Market"), handle, name: String(i["name"]), status: String(i["status"] ?? "DRAFT"), currency: cur, countries: regions, shipping: null };
    this.markets.push(m);
    return { marketCreate: { market: { id: m.id, handle: m.handle }, userErrors: [] } };
  }

  opEcommMarketUpdate(v: Json): Json {
    const m = this.markets.find((x) => x.id === v["id"]);
    const fail = (field: string[], message: string, code: string) => ({ marketUpdate: { market: null, userErrors: [userError(field, message, code)] } });
    if (!m) return fail(["id"], "Market does not exist", "NOT_FOUND");
    const i = v["input"] as Json;
    const cs = i["currencySettings"] as Json | undefined;
    if (cs?.["baseCurrency"]) m.currency = String(cs["baseCurrency"]);
    if (i["status"]) m.status = String(i["status"]);
    const add = ((i["conditions"] as Json | undefined)?.["conditionsToAdd"] as Json | undefined)?.["regionsCondition"] as Json | undefined;
    if (add) for (const r of add["regions"] as Json[]) if (!m.countries.includes(String(r["countryCode"]))) m.countries.push(String(r["countryCode"]));
    const ship = (i["delivery"] as Json | undefined)?.["shipping"] as Json | undefined;
    if (ship) {
      if (!this.shop.marketDrivenShipping) return fail(["input", "delivery"], "Market-driven shipping is not enabled for this shop", "INVALID");
      m.shipping ??= { isEnabled: true, options: [] };
      if (ship["isEnabled"] !== undefined) m.shipping.isEnabled = Boolean(ship["isEnabled"]);
      for (const c of (ship["optionDefinitionsToCreate"] as Json[] | undefined) ?? []) {
        const f = c["flatRate"] as Json;
        if (m.shipping.options.some((o) => o.name === f["name"])) return fail(["input", "delivery", "shipping"], "Name has already been taken", "TAKEN");
        m.shipping.options.push({
          id: this.gid("DeliveryFlatRateOptionDefinition"),
          name: String(f["name"]),
          currency: String(f["currency"]),
          isActive: f["isActive"] !== false,
          free: (f["freeDeliveryMinimumValue"] as Money | undefined) ?? null,
          groups: ((f["rateGroups"] as Json[] | undefined) ?? []).map((g) => ({ id: this.gid("DeliveryFlatRateGroup"), price: (g["rate"] as Json)["price"] as Money })),
        });
      }
      for (const u of (ship["optionDefinitionsToUpdate"] as Json[] | undefined) ?? []) {
        const f = u["flatRate"] as Json;
        const o = m.shipping.options.find((x) => x.id === f["id"]);
        if (!o) return fail(["input"], "Option not found", "NOT_FOUND");
        if (f["isActive"] !== undefined) o.isActive = Boolean(f["isActive"]);
        if (f["currency"]) o.currency = String(f["currency"]);
        if (f["freeDeliveryMinimumValue"]) o.free = f["freeDeliveryMinimumValue"] as Money;
        for (const g of (f["rateGroupsToUpdate"] as Json[] | undefined) ?? []) {
          const grp = o.groups.find((x) => x.id === g["id"]);
          if (grp) grp.price = (g["rate"] as Json)["price"] as Money;
        }
        for (const g of (f["rateGroupsToCreate"] as Json[] | undefined) ?? []) o.groups.push({ id: this.gid("DeliveryFlatRateGroup"), price: (g["rate"] as Json)["price"] as Money });
      }
    }
    return { marketUpdate: { market: { id: m.id, handle: m.handle }, userErrors: [] } };
  }

  opEcommMarketShipping(v: Json): Json {
    const m = this.markets.find((x) => x.id === v["id"]);
    if (!m) return { market: null };
    const shipping = m.shipping && {
      isEnabled: m.shipping.isEnabled,
      optionDefinitions: {
        nodes: m.shipping.options.map((o) => ({
          __typename: "DeliveryFlatRateOptionDefinition",
          id: o.id,
          name: o.name,
          currency: o.currency,
          isActive: o.isActive,
          freeDeliveryMinimumValue: o.free,
          rateGroups: { nodes: o.groups.map((g) => ({ id: g.id, rate: { price: g.price } })) },
        })),
      },
    };
    return { market: { id: m.id, delivery: { shipping } } };
  }

  opEcommDeliveryProfiles(): Json {
    const zones = this.profile.zones.map((z) => ({
      zone: { id: z.id, name: z.name, countries: z.countries.map((c) => ({ code: { countryCode: c, restOfWorld: false } })) },
      methodDefinitions: {
        nodes: z.methods.map((m) => ({
          id: m.id,
          name: m.name,
          active: m.active,
          rateProvider: { id: m.rateId, price: m.price },
          methodConditions: m.conditions.map((c) => ({ field: "TOTAL_PRICE", operator: c.operator, conditionCriteria: { amount: c.amount, currencyCode: c.currencyCode } })),
        })),
      },
    }));
    return {
      deliveryProfiles: {
        nodes: [{ id: this.profile.id, name: "General profile", default: true, profileLocationGroups: [{ locationGroup: { id: this.profile.groupId }, locationGroupZones: { nodes: zones } }] }],
      },
    };
  }

  private method(input: Json): ProfileMethod {
    const rate = input["rateDefinition"] as Json;
    return {
      id: this.gid("DeliveryMethodDefinition"),
      rateId: this.gid("DeliveryRateDefinition"),
      name: String(input["name"]),
      active: input["active"] !== false,
      price: rate["price"] as Money,
      conditions: ((input["priceConditionsToCreate"] as Json[] | undefined) ?? []).map((c) => ({ operator: String(c["operator"]), ...(c["criteria"] as Money) })),
    };
  }

  opEcommDeliveryProfileUpdate(v: Json): Json {
    const fail = (field: string[], message: string) => ({ deliveryProfileUpdate: { profile: null, userErrors: [userError(field, message)] } });
    if (v["id"] !== this.profile.id) return fail(["id"], "Profile not found");
    // Documented behaviour on market-driven shipping: writes to merchant-owned profiles "succeed" without effect.
    if (this.shop.marketDrivenShipping) return { deliveryProfileUpdate: { profile: { id: this.profile.id }, userErrors: [] } };
    for (const g of ((v["profile"] as Json)["locationGroupsToUpdate"] as Json[] | undefined) ?? []) {
      if (g["id"] !== this.profile.groupId) return fail(["profile", "locationGroupsToUpdate"], "Location group not found");
      for (const z of (g["zonesToCreate"] as Json[] | undefined) ?? []) {
        if (this.profile.zones.some((x) => x.name === z["name"])) return fail(["zone", "name"], "Zone name is already taken");
        this.profile.zones.push({
          id: this.gid("DeliveryZone"),
          name: String(z["name"]),
          countries: (z["countries"] as Json[]).map((c) => String(c["code"])),
          methods: ((z["methodDefinitionsToCreate"] as Json[] | undefined) ?? []).map((m) => this.method(m)),
        });
      }
      for (const z of (g["zonesToUpdate"] as Json[] | undefined) ?? []) {
        const zone = this.profile.zones.find((x) => x.id === z["id"]);
        if (!zone) return fail(["zone", "id"], "Zone not found");
        for (const m of (z["methodDefinitionsToCreate"] as Json[] | undefined) ?? []) zone.methods.push(this.method(m));
        for (const m of (z["methodDefinitionsToUpdate"] as Json[] | undefined) ?? []) {
          const cur = zone.methods.find((x) => x.id === m["id"]);
          if (!cur) return fail(["method", "id"], "Method not found");
          if (m["active"] !== undefined) cur.active = Boolean(m["active"]);
          const rate = m["rateDefinition"] as Json | undefined;
          if (rate) cur.price = rate["price"] as Money;
        }
      }
    }
    return { deliveryProfileUpdate: { profile: { id: this.profile.id }, userErrors: [] } };
  }

  opEcommLocalPickupEnable(v: Json): Json {
    const s = v["settings"] as Json;
    const l = this.locations.find((x) => x.id === s["locationId"]);
    if (!l) return { locationLocalPickupEnable: { localPickupSettings: null, userErrors: [userError(["localPickupSettings", "locationId"], "Location not found", "LOCATION_NOT_FOUND")] } };
    l.pickup = { pickupTime: String(s["pickupTime"]), instructions: String(s["instructions"] ?? "") };
    return { locationLocalPickupEnable: { localPickupSettings: { pickupTime: l.pickup.pickupTime }, userErrors: [] } };
  }

  opEcommPageByHandle(v: Json): Json {
    const m = /^handle:(.+)$/.exec(String(v["query"]));
    return { pages: { nodes: this.pages.filter((p) => m && p.handle === m[1]).map((p) => ({ id: p.id, handle: p.handle, title: p.title, isPublished: p.isPublished })) } };
  }

  opEcommPageCreate(v: Json): Json {
    const p = v["page"] as Json;
    const handle = String(p["handle"]);
    if (this.pages.some((x) => x.handle === handle)) return { pageCreate: { page: null, userErrors: [userError(["page", "handle"], "Handle has already been taken", "TAKEN")] } };
    const page = { id: this.gid("Page"), handle, title: String(p["title"]), body: String(p["body"] ?? ""), isPublished: Boolean(p["isPublished"]) };
    this.pages.push(page);
    return { pageCreate: { page: { id: page.id, handle }, userErrors: [] } };
  }

  opEcommDiscountByCode(v: Json): Json {
    const d = this.discounts.find((x) => x.code.toLowerCase() === String(v["code"]).toLowerCase());
    return { codeDiscountNodeByCode: d ? { id: d.id } : null };
  }

  opEcommDiscountCodeBasicCreate(v: Json): Json {
    const i = v["basicCodeDiscount"] as Json;
    const code = String(i["code"]);
    const fail = (field: string[], message: string, c: string) => ({ discountCodeBasicCreate: { codeDiscountNode: null, userErrors: [userError(field, message, c)] } });
    if (this.discounts.some((x) => x.code.toLowerCase() === code.toLowerCase())) return fail(["basicCodeDiscount", "code"], "Code must be unique.", "TAKEN");
    if (!i["startsAt"]) return fail(["basicCodeDiscount", "startsAt"], "Starts at can't be blank", "BLANK");
    const pct = Number(((i["customerGets"] as Json)["value"] as Json)["percentage"]);
    if (!(pct > 0 && pct <= 1)) return fail(["basicCodeDiscount", "customerGets", "value", "percentage"], "Percentage must be between 0 and 1", "VALUE_OUTSIDE_RANGE");
    const d = { id: this.gid("DiscountCodeNode"), code, input: i };
    this.discounts.push(d);
    return { discountCodeBasicCreate: { codeDiscountNode: { id: d.id }, userErrors: [] } };
  }

  opEcommStorefrontTokens(): Json {
    return { shop: { storefrontAccessTokens: { nodes: this.tokens } } };
  }

  opEcommStorefrontTokenCreate(v: Json): Json {
    if (this.tokens.length >= 100) return { storefrontAccessTokenCreate: { storefrontAccessToken: null, userErrors: [userError(["input"], "Reached storefront access token limit of 100.")] } };
    const t = { id: this.gid("StorefrontAccessToken"), title: String((v["input"] as Json)["title"]), accessToken: `sf_fake_${this.seq}` };
    this.tokens.push(t);
    return { storefrontAccessTokenCreate: { storefrontAccessToken: { ...t, accessScopes: [{ handle: "unauthenticated_read_product_listings" }] }, userErrors: [] } };
  }

  opEcommCollectionByHandle(v: Json): Json {
    const c = this.collections.find((x) => x.handle === v["handle"]);
    if (!c) return { collectionByIdentifier: null };
    const out: Json = { id: c.id, handle: c.handle, title: c.title };
    if (v["withPublication"]) out["publishedOnPublication"] = this.published.has(`${c.id}|${String(v["publicationId"])}`);
    return { collectionByIdentifier: out };
  }

  opEcommCollectionCreate(v: Json): Json {
    const i = v["collection"] as Json;
    const handle = String(i["handle"]);
    if (this.collections.some((x) => x.handle === handle)) return { collectionCreate: { collection: null, userErrors: [userError(["handle"], "Handle has already been taken")] } };
    const c = { id: this.gid("Collection"), handle, title: String(i["title"]), productIds: new Set<string>() };
    this.collections.push(c);
    return { collectionCreate: { collection: { id: c.id, handle }, userErrors: [] } };
  }

  opEcommCollectionAddProducts(v: Json): Json {
    const c = this.collections.find((x) => x.id === v["id"]);
    if (!c) return { collectionAddProducts: { collection: null, userErrors: [userError(["id"], "Collection does not exist")] } };
    for (const id of v["productIds"] as string[]) {
      if (c.productIds.has(id)) return { collectionAddProducts: { collection: null, userErrors: [userError(["productIds"], "Error adding product to collection: product is already in the collection")] } };
      c.productIds.add(id);
    }
    return { collectionAddProducts: { collection: { id: c.id }, userErrors: [] } };
  }

  opEcommPublish(v: Json): Json {
    for (const p of v["input"] as Json[]) {
      if (p["publicationId"] !== this.publicationId && p["publicationId"] !== this.onlineStoreId) return { publishablePublish: { userErrors: [userError(["input", "publicationId"], "Publication does not exist")] } };
      this.published.add(`${String(v["id"])}|${String(p["publicationId"])}`);
    }
    return { publishablePublish: { userErrors: [] } };
  }

  opEcommProductByHandle(v: Json): Json {
    const p = this.products.find((x) => x.handle === v["handle"]);
    return { productByIdentifier: p ? this.productView(p, v) : null };
  }

  opEcommProductSet(v: Json): Json {
    const input = v["input"] as Json;
    const handle = String((v["identifier"] as Json | undefined)?.["handle"] ?? input["handle"]);
    const fail = (field: string[], message: string, code = "INVALID") => ({ productSet: { product: null, userErrors: [userError(field, message, code)] } });
    const options = ((input["productOptions"] as Json[] | undefined) ?? []).map((o, i) => ({
      name: String(o["name"]),
      position: Number(o["position"] ?? i + 1),
      values: (o["values"] as Json[]).map((x) => String(x["name"])),
    }));
    if (options.length > 3) return fail(["input", "productOptions"], "Product can have a maximum of 3 options");
    const variantsIn = (input["variants"] as Json[] | undefined) ?? null;
    let p = this.products.find((x) => x.handle === handle);
    const isNew = !p;
    if (!p) {
      if (!input["title"]) return fail(["input", "title"], "Title can't be blank", "BLANK");
      p = { id: this.gid("Product"), handle, title: "", descriptionHtml: "", vendor: this.shop.name, productType: "", tags: [], status: "ACTIVE", options: [{ name: "Title", position: 1, values: ["Default Title"] }], variants: [], media: [] };
      if (!variantsIn) p.variants.push({ id: this.gid("ProductVariant"), sku: null, price: "0.00", compareAtPrice: null, taxable: true, tracked: false, quantity: 0, weight: null, selectedOptions: [{ name: "Title", value: "Default Title" }], position: 1 });
    }
    const productOptions = options.length ? options : p.options;
    let nextVariants = p.variants;
    if (variantsIn) {
      const next: Variant[] = [];
      const combos = new Set<string>();
      for (const [i, vi] of variantsIn.entries()) {
        const at = ["input", "variants", String(i)];
        const ov = (vi["optionValues"] as Json[]).map((o) => ({ name: String(o["optionName"]), value: String(o["name"]) }));
        for (const o of ov) {
          const opt = productOptions.find((x) => x.name === o.name);
          if (!opt || !opt.values.includes(o.value)) return fail([...at, "optionValues"], `Option value ${o.name}: ${o.value} does not exist in productOptions`, "OPTION_VALUE_DOES_NOT_EXIST");
        }
        if (ov.length !== productOptions.length) return fail(at, "Variant must have a value for every option", "INVALID_VARIANT");
        const key = JSON.stringify(ov);
        if (combos.has(key)) return fail(at, "The variant already exists", "VARIANT_ALREADY_EXISTS");
        combos.add(key);
        const existing = vi["id"] ? p.variants.find((x) => x.id === vi["id"]) : p.variants.find((x) => JSON.stringify(x.selectedOptions) === key);
        if (vi["id"] && !existing) return fail([...at, "id"], "Variant does not exist on this product", "PRODUCT_VARIANT_DOES_NOT_EXIST");
        const item = (vi["inventoryItem"] as Json | undefined) ?? {};
        const base: Variant = existing ?? { id: this.gid("ProductVariant"), sku: null, price: "0.00", compareAtPrice: null, taxable: true, tracked: false, quantity: 0, weight: null, selectedOptions: ov, position: i + 1 };
        const nv: Variant = { ...base, selectedOptions: ov, position: Number(vi["position"] ?? i + 1) };
        if (vi["sku"] !== undefined) nv.sku = vi["sku"] === null ? null : String(vi["sku"]);
        if (vi["price"] !== undefined) nv.price = money(vi["price"]);
        if (vi["compareAtPrice"] !== undefined) nv.compareAtPrice = vi["compareAtPrice"] === null ? null : money(vi["compareAtPrice"]);
        if (vi["taxable"] !== undefined) nv.taxable = Boolean(vi["taxable"]);
        if (item["tracked"] !== undefined) nv.tracked = Boolean(item["tracked"]);
        const w = (item["measurement"] as Json | undefined)?.["weight"] as { value: number; unit: string } | undefined;
        if (w) nv.weight = { unit: w.unit, value: w.value };
        for (const q of (vi["inventoryQuantities"] as Json[] | undefined) ?? []) {
          if (!this.locations.some((l) => l.id === q["locationId"])) return fail([...at, "inventoryQuantities"], "Location does not exist", "LOCATION_NOT_FOUND");
          if (!nv.tracked) return fail([...at, "inventoryQuantities"], "Inventory item is not tracked", "INVENTORY_NOT_TRACKED");
          nv.quantity = Number(q["quantity"]);
        }
        next.push(nv);
      }
      nextVariants = next;
    } else if (options.length) {
      return fail(["input", "variants"], "Variants are required when productOptions change", "INVALID");
    }
    // Validation passed: apply.
    if (isNew) this.products.push(p);
    if (input["title"] !== undefined) p.title = String(input["title"]);
    if (input["descriptionHtml"] !== undefined) p.descriptionHtml = String(input["descriptionHtml"]);
    if (input["vendor"] !== undefined) p.vendor = String(input["vendor"]);
    if (input["productType"] !== undefined) p.productType = String(input["productType"]);
    if (input["tags"] !== undefined) p.tags = [...new Set((input["tags"] as string[]).map((t) => t.trim()))];
    if (input["status"] !== undefined) p.status = String(input["status"]);
    if (input["files"] !== undefined) p.media = (input["files"] as Json[]).map((f) => ({ url: String(f["originalSource"]), alt: String(f["alt"] ?? "") }));
    p.options = productOptions;
    // List semantics: variants not in the input are deleted (with their metafields).
    for (const old of p.variants) {
      if (nextVariants.some((x) => x.id === old.id)) continue;
      for (const k of [...this.metafields.keys()]) if (k.startsWith(`${old.id}|`)) this.metafields.delete(k);
    }
    p.variants = nextVariants;
    return { productSet: { product: this.productView(p, v), userErrors: [] } };
  }

  private ownerExists(id: string): boolean {
    return this.products.some((p) => p.id === id || p.variants.some((x) => x.id === id));
  }

  opEcommMetafieldsSet(v: Json): Json {
    const list = v["metafields"] as Json[];
    if (list.length > 25) return { metafieldsSet: { metafields: null, userErrors: [userError(["metafields"], "Exceeded the maximum metafields input limit of 25.", "LESS_THAN_OR_EQUAL_TO")] } };
    const errors: unknown[] = [];
    list.forEach((m, i) => {
      const at = ["metafields", String(i)];
      if (!this.ownerExists(String(m["ownerId"]))) errors.push(userError([...at, "ownerId"], "Owner does not exist", "INVALID"));
      const def = this.definitions.find((d) => d.namespace === m["namespace"] && d.key === m["key"]);
      const type = String(m["type"] ?? def?.type ?? "");
      if (def && def.type !== type) errors.push(userError([...at, "type"], `Type must be ${def.type}`, "INVALID_TYPE"));
      const value = String(m["value"]);
      if (type === "number_integer" && !/^-?\d+$/.test(value)) errors.push(userError([...at, "value"], "Value must be an integer", "INVALID_VALUE"));
      if (type === "json") {
        try {
          JSON.parse(value);
        } catch {
          errors.push(userError([...at, "value"], "Value must be valid JSON", "INVALID_VALUE"));
        }
      }
    });
    if (errors.length) return { metafieldsSet: { metafields: null, userErrors: errors } };
    for (const m of list) this.metafields.set(`${String(m["ownerId"])}|${String(m["namespace"])}|${String(m["key"])}`, { type: String(m["type"]), value: String(m["value"]) });
    return { metafieldsSet: { metafields: list.map((m) => ({ id: this.gid("Metafield"), key: m["key"] })), userErrors: [] } };
  }

  opEcommMetafieldsDelete(v: Json): Json {
    const deleted: Json[] = [];
    for (const m of v["metafields"] as Json[]) {
      if (this.metafields.delete(`${String(m["ownerId"])}|${String(m["namespace"])}|${String(m["key"])}`)) deleted.push({ key: m["key"] });
    }
    return { metafieldsDelete: { deletedMetafields: deleted, userErrors: [] } };
  }

  opEcommVariantPrices(v: Json): Json {
    const all = this.products.flatMap((p) => [...p.variants].sort((a, b) => a.position - b.position).map((x) => ({ p, x })));
    const start = v["after"] ? Number(String(v["after"]).replace("cursor:", "")) : 0;
    const page = all.slice(start, start + 100);
    const end = start + page.length;
    return {
      productVariants: {
        pageInfo: { hasNextPage: end < all.length, endCursor: page.length ? `cursor:${end}` : null },
        nodes: page.map(({ p, x }) => ({
          id: x.id,
          sku: x.sku,
          price: x.price,
          compareAtPrice: x.compareAtPrice,
          product: { handle: p.handle },
          lowest: this.metafieldValue(x.id, "lowest_price_30d"),
          history: this.metafieldValue(x.id, "price_history"),
        })),
      },
    };
  }

  /** Test helper: change a variant price the way a merchant would in the admin. */
  setPrice(sku: string, price: string, compareAtPrice: string | null = null): void {
    for (const p of this.products) {
      for (const x of p.variants) {
        if (x.sku !== sku) continue;
        x.price = money(price);
        x.compareAtPrice = compareAtPrice === null ? null : money(compareAtPrice);
        return;
      }
    }
    throw new Error(`no variant ${sku}`);
  }

  /** Test helper: product view by handle. */
  product(handle: string): Product | undefined {
    return this.products.find((p) => p.handle === handle);
  }
}
