/**
 * Idempotent provisioning of a Shopify store from backend/config/*.json (generated from the shop manifest).
 * Run: npm run provision (see backend/README.md). A second run must report only "unchanged".
 *
 * What it does: ecomm metafield definitions (Storefront API access), markets + currencies, shipping rates,
 * local pickup, legal pages, discount codes, a Storefront API access token (backend/.storefront-token).
 * What it cannot do (prints a manual checklist): store currency, tax-inclusive prices, payments, apps, policies.
 */
import { writeFileSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { AdminClient, assertNoUserErrors, type UserError } from "./lib/admin.ts";
import { loadShippingConfig, loadStoreConfig, type ShippingConfig, type ShippingZone, type StoreConfig } from "./lib/config.ts";
import { BACKEND_DIR, loadEnv } from "./lib/env.ts";
import { ECOMM_NAMESPACE, METAFIELD_DEFINITIONS as BASE_DEFINITIONS } from "./lib/metafields.ts";
import { COMPLIANCE_METAFIELD_DEFINITIONS } from "./lib/compliance.ts";

// PRD-014: compliance definitions live in the compliance module; provision creates both sets.
const METAFIELD_DEFINITIONS = [...BASE_DEFINITIONS, ...COMPLIANCE_METAFIELD_DEFINITIONS.filter((c) => !BASE_DEFINITIONS.some((d) => d.key === c.key && d.ownerType === c.ownerType))];
import { toDecimal, toMinor } from "./lib/money.ts";
import * as ops from "./lib/ops.ts";
import { Counts } from "./lib/products.ts";

export interface ShopInfo {
  shop: { name: string; myshopifyDomain: string; currencyCode: string; taxesIncluded: boolean; weightUnit: string; features: { marketDrivenShipping: boolean } };
  currentAppInstallation: { publication: { id: string; name: string } | null };
  publications: { nodes: { id: string; name: string }[] };
  locations: { nodes: { id: string; name: string; isPrimary: boolean; isActive: boolean; fulfillsOnlineOrders: boolean; localPickupSettingsV2: { pickupTime: string } | null }[] };
  /** true when the app lacks read_locations: ids only (default delivery profile), no names or pickup settings. */
  locationsLimited: boolean;
}

/** Name of the default sales channel used when the app has no publication of its own. */
export const ONLINE_STORE_PUBLICATION = "Online Store";

export interface ProvisionResult {
  counts: Counts;
  manual: string[];
  storefrontToken: string | null;
}

export interface ProvisionOptions {
  store: StoreConfig;
  shipping: ShippingConfig;
  /** Where the Storefront token is written; null = do not write (tests). */
  tokenFile?: string | null;
  log?: (msg: string) => void;
  /** Overrides the publication(s) products are published to (env SHOPIFY_PUBLICATION_IDS). */
  publicationIds?: string[];
  now?: () => Date;
}

export async function getShopInfo(client: AdminClient): Promise<ShopInfo> {
  const base = await client.request<Omit<ShopInfo, "locations" | "locationsLimited">>(ops.SHOP);
  try {
    const loc = await client.request<Pick<ShopInfo, "locations">>(ops.LOCATIONS);
    return { ...base, ...loc, locationsLimited: false };
  } catch (e) {
    if (!(e instanceof Error) || !e.message.includes("ACCESS_DENIED")) throw e;
    const d = await client.request<{ deliveryProfiles: { nodes: { default: boolean; profileLocationGroups: { locationGroup: { locations: { nodes: { id: string }[] } } }[] }[] } }>(ops.LOCATION_IDS);
    const profile = d.deliveryProfiles.nodes.find((p) => p.default) ?? d.deliveryProfiles.nodes[0];
    const ids = [...new Set((profile?.profileLocationGroups ?? []).flatMap((g) => g.locationGroup.locations.nodes.map((n) => n.id)))];
    const nodes = ids.map((id, i) => ({ id, name: id, isPrimary: i === 0, isActive: true, fulfillsOnlineOrders: true, localPickupSettingsV2: null }));
    return { ...base, locations: { nodes }, locationsLimited: true };
  }
}

/** Publication(s) for the storefront: explicit list, else the publication of this app (its headless sales channel). */
export function resolvePublicationIds(info: ShopInfo, explicit?: string[]): string[] {
  if (explicit?.length) return explicit;
  const own = info.currentAppInstallation.publication?.id;
  if (own) return [own];
  const online = info.publications.nodes.find((p) => p.name === ONLINE_STORE_PUBLICATION)?.id;
  return online ? [online] : [];
}

export function primaryLocation(info: ShopInfo): string | null {
  const active = info.locations.nodes.filter((l) => l.isActive);
  return (active.find((l) => l.isPrimary) ?? active.find((l) => l.fulfillsOnlineOrders) ?? active[0])?.id ?? null;
}

export async function provision(client: AdminClient, opts: ProvisionOptions): Promise<ProvisionResult> {
  const log = opts.log ?? (() => {});
  const counts = new Counts();
  const manual: string[] = [];
  const { store, shipping } = opts;
  const info = await getShopInfo(client);
  const s = info.shop;
  log(`shop ${s.name} (${s.myshopifyDomain}), currency ${s.currencyCode}, market-driven shipping: ${s.features.marketDrivenShipping}`);

  if (s.currencyCode !== store.currency) manual.push(`Waluta sklepu to ${s.currencyCode}, manifest wymaga ${store.currency}: Ustawienia > Szczegóły sklepu > Waluta sklepu (tylko w panelu, przed pierwszą sprzedażą).`);
  if (s.taxesIncluded !== store.pricesIncludeTax) manual.push(`Ceny ${store.pricesIncludeTax ? "brutto (z VAT)" : "netto"}: Ustawienia > Podatki i cła > „Wszystkie ceny zawierają podatek” = ${store.pricesIncludeTax ? "włączone" : "wyłączone"} (API tego nie ustawia).`);
  if (s.weightUnit !== store.weightUnit) manual.push(`Jednostka wagi to ${s.weightUnit}, zalecane ${store.weightUnit}: Ustawienia > Ogólne > Jednostki (import i tak podaje wagę w kg).`);
  const publicationIds = resolvePublicationIds(info, opts.publicationIds);
  if (!opts.publicationIds?.length && !info.currentAppInstallation.publication && publicationIds.length) manual.push(`Aplikacja nie jest kanałem sprzedaży (brak własnej publication): produkty publikujemy w kanale „${ONLINE_STORE_PUBLICATION}”. Inny kanał: SHOPIFY_PUBLICATION_IDS.`);
  if (info.locationsLimited) manual.push("Brak zakresu read_locations: lokalizację magazynu biorę z domyślnego profilu dostawy; odbioru osobistego nie konfiguruję (dodaj zakres read_locations albo włącz go w Ustawienia > Wysyłka i dostawa).");
  if (!publicationIds.length) manual.push("Aplikacja nie ma własnego kanału sprzedaży (publication): produkty i kolekcje opublikuj ręcznie w kanale storefrontu albo ustaw SHOPIFY_PUBLICATION_IDS.");

  await provisionMetafieldDefinitions(client, counts);
  const markets = await provisionMarkets(client, store, counts);
  if (s.features.marketDrivenShipping) await provisionMarketShipping(client, store, shipping, markets, counts, manual);
  else await provisionProfileShipping(client, store, shipping, s.currencyCode, counts, manual);
  await provisionLocalPickup(client, info, shipping, counts, manual);
  await provisionPages(client, store, counts);
  await provisionDiscounts(client, store, counts, opts.now ?? (() => new Date()));
  const token = await provisionStorefrontToken(client, store, counts);
  if (opts.tokenFile !== null) {
    const file = opts.tokenFile ?? join(BACKEND_DIR, ".storefront-token");
    if (!existsSync(file) || readFileSync(file, "utf8").trim() !== token) writeFileSync(file, `${token}\n`);
  }
  return { counts, manual, storefrontToken: token };
}

async function provisionMetafieldDefinitions(client: AdminClient, counts: Counts): Promise<void> {
  for (const ownerType of [...new Set(METAFIELD_DEFINITIONS.map((d) => d.ownerType))]) {
    const data = await client.request<{ metafieldDefinitions: { nodes: { id: string; key: string; type: { name: string }; access: { storefront: string | null } }[] } }>(ops.METAFIELD_DEFINITIONS, { ownerType, namespace: ECOMM_NAMESPACE });
    const existing = new Map(data.metafieldDefinitions.nodes.map((n) => [n.key, n]));
    for (const def of METAFIELD_DEFINITIONS.filter((d) => d.ownerType === ownerType)) {
      const cur = existing.get(def.key);
      if (!cur) {
        const res = await client.request<{ metafieldDefinitionCreate: { userErrors: UserError[] } }>(ops.METAFIELD_DEFINITION_CREATE, {
          definition: { name: def.name, namespace: ECOMM_NAMESPACE, key: def.key, type: def.type, description: def.description, ownerType, access: { storefront: def.storefront } },
        });
        assertNoUserErrors(`metafieldDefinitionCreate ${def.key}`, res.metafieldDefinitionCreate.userErrors);
        counts.add("metafield definitions", "created");
        continue;
      }
      if (cur.type.name !== def.type) throw new Error(`Metafield definition ${ECOMM_NAMESPACE}.${def.key} (${ownerType}) has type ${cur.type.name}, expected ${def.type}. Delete it in Settings > Custom data and run provision again.`);
      if ((cur.access.storefront ?? "NONE") !== def.storefront) {
        const res = await client.request<{ metafieldDefinitionUpdate: { userErrors: UserError[] } }>(ops.METAFIELD_DEFINITION_UPDATE, {
          definition: { namespace: ECOMM_NAMESPACE, key: def.key, ownerType, access: { storefront: def.storefront } },
        });
        assertNoUserErrors(`metafieldDefinitionUpdate ${def.key}`, res.metafieldDefinitionUpdate.userErrors);
        counts.add("metafield definitions", "updated");
      } else counts.add("metafield definitions", "unchanged");
    }
  }
}

export interface MarketNode {
  id: string;
  handle: string;
  name: string;
  status: string;
  currencySettings: { baseCurrency: { currencyCode: string }; localCurrencies: boolean } | null;
  conditions: { regionsCondition: { regions: { nodes: { code?: string }[] } } | null } | null;
}

const marketCountries = (m: MarketNode) => (m.conditions?.regionsCondition?.regions.nodes ?? []).map((r) => r.code).filter((c): c is string => !!c);

async function listMarkets(client: AdminClient): Promise<MarketNode[]> {
  return (await client.request<{ markets: { nodes: MarketNode[] } }>(ops.MARKETS)).markets.nodes;
}

async function provisionMarkets(client: AdminClient, store: StoreConfig, counts: Counts): Promise<MarketNode[]> {
  const markets = await listMarkets(client);
  let changed = false;
  for (const want of store.markets) {
    // By handle, else a market that covers only (some of) our countries - never repurpose a wider market (e.g. "International").
    const found =
      markets.find((m) => m.handle === want.handle) ??
      markets.find((m) => marketCountries(m).length > 0 && marketCountries(m).every((c) => want.countries.includes(c)));
    if (!found) {
      const res = await client.request<{ marketCreate: { userErrors: UserError[] } }>(ops.MARKET_CREATE, {
        input: {
          name: want.name,
          handle: want.handle,
          status: "ACTIVE",
          conditions: { regionsCondition: { regions: want.countries.map((countryCode) => ({ countryCode })) } },
          currencySettings: { baseCurrency: want.currency, localCurrencies: false },
        },
      });
      assertNoUserErrors(`marketCreate ${want.handle}`, res.marketCreate.userErrors);
      counts.add("markets", "created");
      changed = true;
      continue;
    }
    const input: Record<string, unknown> = {};
    if (found.currencySettings?.baseCurrency.currencyCode !== want.currency) input["currencySettings"] = { baseCurrency: want.currency, localCurrencies: false };
    if (found.status !== "ACTIVE") input["status"] = "ACTIVE";
    const missing = want.countries.filter((c) => !marketCountries(found).includes(c));
    if (missing.length) input["conditions"] = { conditionsToAdd: { regionsCondition: { regions: missing.map((countryCode) => ({ countryCode })) } } };
    if (!Object.keys(input).length) {
      counts.add("markets", "unchanged");
      continue;
    }
    const res = await client.request<{ marketUpdate: { userErrors: UserError[] } }>(ops.MARKET_UPDATE, { id: found.id, input });
    assertNoUserErrors(`marketUpdate ${found.handle}`, res.marketUpdate.userErrors);
    counts.add("markets", "updated");
    changed = true;
  }
  return changed ? listMarkets(client) : markets;
}

interface FlatOption {
  __typename: string;
  id?: string;
  name?: string;
  currency?: string;
  isActive?: boolean;
  freeDeliveryMinimumValue?: { amount: string; currencyCode: string } | null;
  rateGroups?: { nodes: { id: string; rate: { price: { amount: string; currencyCode: string } } }[] };
}

const zoneCurrency = (z: ShippingZone, store: StoreConfig) => z.currency ?? store.currency;

async function provisionMarketShipping(client: AdminClient, store: StoreConfig, shipping: ShippingConfig, markets: MarketNode[], counts: Counts, manual: string[]): Promise<void> {
  for (const zone of shipping.shippingZones) {
    const market =
      markets.find((m) => marketCountries(m).length > 0 && marketCountries(m).every((c) => zone.countries.includes(c))) ??
      markets.find((m) => marketCountries(m).some((c) => zone.countries.includes(c)));
    if (!market) {
      manual.push(`Strefa wysyłki „${zone.name}” (${zone.countries.join(", ")}): brak rynku z tymi krajami — dodaj rynek w config/store.json albo w panelu.`);
      continue;
    }
    const data = await client.request<{ market: { delivery: { shipping: { isEnabled: boolean; optionDefinitions: { nodes: FlatOption[] } } | null } } | null }>(ops.MARKET_SHIPPING, { id: market.id });
    const cfg = data.market?.delivery.shipping ?? null;
    const options = (cfg?.optionDefinitions.nodes ?? []).filter((o) => o.__typename === "DeliveryFlatRateOptionDefinition");
    const currency = zoneCurrency(zone, store);
    const free = zone.freeShippingFrom ? { amount: toDecimal(toMinor(zone.freeShippingFrom)), currencyCode: currency } : null;
    const toCreate: unknown[] = [];
    const toUpdate: unknown[] = [];
    for (const m of zone.methods.filter((x) => x.type === "flat_rate")) {
      const price = { amount: toDecimal(toMinor(m.cost)), currencyCode: currency };
      const cur = options.find((o) => o.name === m.title);
      if (!cur) {
        toCreate.push({ flatRate: { name: m.title, currency, isActive: true, rateGroups: [{ rate: { price } }], ...(free ? { freeDeliveryMinimumValue: free } : {}) } });
        counts.add("shipping rates", "created");
        continue;
      }
      const group = cur.rateGroups?.nodes[0];
      const samePrice = group && toMinor(group.rate.price.amount) === toMinor(price.amount) && group.rate.price.currencyCode === currency;
      const sameFree = !free || (cur.freeDeliveryMinimumValue && toMinor(cur.freeDeliveryMinimumValue.amount) === toMinor(free.amount));
      if (samePrice && sameFree && cur.isActive && cur.currency === currency) {
        counts.add("shipping rates", "unchanged");
        continue;
      }
      const upd: Record<string, unknown> = { id: cur.id, isActive: true, currency };
      if (free) upd["freeDeliveryMinimumValue"] = free;
      if (group) upd["rateGroupsToUpdate"] = [{ id: group.id, rate: { price } }];
      else upd["rateGroupsToCreate"] = [{ rate: { price } }];
      toUpdate.push({ flatRate: upd });
      counts.add("shipping rates", "updated");
    }
    if (!toCreate.length && !toUpdate.length && cfg?.isEnabled !== false) continue;
    const shippingInput: Record<string, unknown> = { isEnabled: true };
    if (toCreate.length) shippingInput["optionDefinitionsToCreate"] = toCreate;
    if (toUpdate.length) shippingInput["optionDefinitionsToUpdate"] = toUpdate;
    const res = await client.request<{ marketUpdate: { userErrors: UserError[] } }>(ops.MARKET_UPDATE, { id: market.id, input: { delivery: { shipping: shippingInput } } });
    assertNoUserErrors(`marketUpdate shipping ${market.handle}`, res.marketUpdate.userErrors);
  }
}

interface ProfileMethod {
  id: string;
  name: string;
  active: boolean;
  rateProvider: { id?: string; price?: { amount: string; currencyCode: string } };
}

interface ProfileNode {
  id: string;
  default: boolean;
  profileLocationGroups: {
    locationGroup: { id: string };
    locationGroupZones: { nodes: { zone: { id: string; name: string }; methodDefinitions: { nodes: ProfileMethod[] } }[] };
  }[];
}

export const FREE_SHIPPING_METHOD = "Darmowa dostawa";

async function provisionProfileShipping(client: AdminClient, store: StoreConfig, shipping: ShippingConfig, shopCurrency: string, counts: Counts, manual: string[]): Promise<void> {
  const data = await client.request<{ deliveryProfiles: { nodes: ProfileNode[] } }>(ops.DELIVERY_PROFILES);
  const profile = data.deliveryProfiles.nodes.find((p) => p.default);
  const group = profile?.profileLocationGroups[0];
  if (!profile || !group) {
    manual.push("Brak domyślnego profilu wysyłki z lokalizacją: dodaj lokalizację w Ustawienia > Lokalizacje i uruchom provision ponownie.");
    return;
  }
  const zonesToCreate: unknown[] = [];
  const zonesToUpdate: unknown[] = [];
  for (const zone of shipping.shippingZones) {
    if (zoneCurrency(zone, store) !== shopCurrency) {
      manual.push(`Strefa „${zone.name}”: stawki w ${zoneCurrency(zone, store)}, a profile wysyłki liczą w walucie sklepu (${shopCurrency}) — ustaw stawki w panelu albo przejdź na wysyłkę per rynek (market-driven shipping).`);
      continue;
    }
    const wanted = zone.methods
      .filter((m) => m.type === "flat_rate")
      .map((m) => ({ name: m.title, minor: toMinor(m.cost), condition: null as number | null }));
    if (zone.freeShippingFrom) wanted.push({ name: FREE_SHIPPING_METHOD, minor: 0, condition: toMinor(zone.freeShippingFrom) });
    const methodInput = (w: (typeof wanted)[number]) => ({
      name: w.name,
      active: true,
      rateDefinition: { price: { amount: toDecimal(w.minor), currencyCode: shopCurrency } },
      ...(w.condition !== null ? { priceConditionsToCreate: [{ criteria: { amount: toDecimal(w.condition), currencyCode: shopCurrency }, operator: "GREATER_THAN_OR_EQUAL_TO" }] } : {}),
    });
    const existing = group.locationGroupZones.nodes.find((z) => z.zone.name === zone.name);
    if (!existing) {
      zonesToCreate.push({ name: zone.name, countries: zone.countries.map((code) => ({ code, includeAllProvinces: true })), methodDefinitionsToCreate: wanted.map(methodInput) });
      for (const _ of wanted) counts.add("shipping rates", "created");
      continue;
    }
    const create: unknown[] = [];
    const update: unknown[] = [];
    for (const w of wanted) {
      const cur = existing.methodDefinitions.nodes.find((m) => m.name === w.name);
      if (!cur) {
        create.push(methodInput(w));
        counts.add("shipping rates", "created");
      } else if (!cur.active || !cur.rateProvider.price || toMinor(cur.rateProvider.price.amount) !== w.minor) {
        update.push({ id: cur.id, active: true, rateDefinition: { ...(cur.rateProvider.id ? { id: cur.rateProvider.id } : {}), price: { amount: toDecimal(w.minor), currencyCode: shopCurrency } } });
        counts.add("shipping rates", "updated");
      } else counts.add("shipping rates", "unchanged");
    }
    if (create.length || update.length) zonesToUpdate.push({ id: existing.zone.id, ...(create.length ? { methodDefinitionsToCreate: create } : {}), ...(update.length ? { methodDefinitionsToUpdate: update } : {}) });
  }
  if (!zonesToCreate.length && !zonesToUpdate.length) return;
  const res = await client.request<{ deliveryProfileUpdate: { userErrors: UserError[] } }>(ops.DELIVERY_PROFILE_UPDATE, {
    id: profile.id,
    profile: { locationGroupsToUpdate: [{ id: group.locationGroup.id, ...(zonesToCreate.length ? { zonesToCreate } : {}), ...(zonesToUpdate.length ? { zonesToUpdate } : {}) }] },
  });
  assertNoUserErrors("deliveryProfileUpdate", res.deliveryProfileUpdate.userErrors);
}

async function provisionLocalPickup(client: AdminClient, info: ShopInfo, shipping: ShippingConfig, counts: Counts, manual: string[]): Promise<void> {
  const pickup = shipping.shippingZones.flatMap((z) => z.methods).find((m) => m.type === "local_pickup");
  if (!pickup) return;
  if (info.locationsLimited) return; // reported once in the manual list
  const locationId = primaryLocation(info);
  const location = info.locations.nodes.find((l) => l.id === locationId);
  if (!location) {
    manual.push("Odbiór osobisty: brak aktywnej lokalizacji — dodaj ją w Ustawienia > Lokalizacje.");
    return;
  }
  if (location.localPickupSettingsV2) {
    counts.add("local pickup", "unchanged");
    return;
  }
  const res = await client.request<{ locationLocalPickupEnable: { userErrors: UserError[] } }>(ops.LOCAL_PICKUP_ENABLE, {
    settings: { locationId: location.id, pickupTime: pickup.pickupTime ?? "TWENTY_FOUR_HOURS", ...(pickup.instructions ? { instructions: pickup.instructions } : {}) },
  });
  assertNoUserErrors("locationLocalPickupEnable", res.locationLocalPickupEnable.userErrors);
  counts.add("local pickup", "created");
  manual.push(`Odbiór osobisty włączony w lokalizacji „${location.name}”: sprawdź adres i godziny w Ustawienia > Wysyłka i dostawa > Odbiór osobisty.`);
}

async function provisionPages(client: AdminClient, store: StoreConfig, counts: Counts): Promise<void> {
  for (const p of store.pages) {
    const found = await client.request<{ pages: { nodes: { handle: string }[] } }>(ops.PAGE_BY_HANDLE, { query: `handle:${p.handle}` });
    if (found.pages.nodes.some((n) => n.handle === p.handle)) {
      counts.add("pages", "unchanged");
      continue;
    }
    const res = await client.request<{ pageCreate: { userErrors: UserError[] } }>(ops.PAGE_CREATE, {
      page: { title: p.title, handle: p.handle, isPublished: true, body: p.body },
    });
    assertNoUserErrors(`pageCreate ${p.handle}`, res.pageCreate.userErrors);
    counts.add("pages", "created");
  }
}

async function provisionDiscounts(client: AdminClient, store: StoreConfig, counts: Counts, now: () => Date): Promise<void> {
  for (const d of store.discounts) {
    const found = await client.request<{ codeDiscountNodeByCode: { id: string } | null }>(ops.DISCOUNT_BY_CODE, { code: d.code });
    if (found.codeDiscountNodeByCode) {
      counts.add("discounts", "unchanged");
      continue;
    }
    const res = await client.request<{ discountCodeBasicCreate: { userErrors: UserError[] } }>(ops.DISCOUNT_CODE_BASIC_CREATE, {
      basicCodeDiscount: {
        title: d.title,
        code: d.code,
        startsAt: now().toISOString(),
        context: { all: "ALL" },
        customerGets: { value: { percentage: d.percentage / 100 }, items: { all: true } },
        appliesOncePerCustomer: true,
      },
    });
    assertNoUserErrors(`discountCodeBasicCreate ${d.code}`, res.discountCodeBasicCreate.userErrors);
    counts.add("discounts", "created");
  }
}

async function provisionStorefrontToken(client: AdminClient, store: StoreConfig, counts: Counts): Promise<string> {
  const data = await client.request<{ shop: { storefrontAccessTokens: { nodes: { title: string; accessToken: string }[] } } }>(ops.STOREFRONT_TOKENS);
  const existing = data.shop.storefrontAccessTokens.nodes.find((t) => t.title === store.storefrontToken.title);
  if (existing) {
    counts.add("storefront token", "unchanged");
    return existing.accessToken;
  }
  const res = await client.request<{ storefrontAccessTokenCreate: { storefrontAccessToken: { accessToken: string } | null; userErrors: UserError[] } }>(ops.STOREFRONT_TOKEN_CREATE, { input: { title: store.storefrontToken.title } });
  assertNoUserErrors("storefrontAccessTokenCreate", res.storefrontAccessTokenCreate.userErrors);
  counts.add("storefront token", "created");
  return res.storefrontAccessTokenCreate.storefrontAccessToken!.accessToken;
}

export function publicationIdsFromEnv(env: NodeJS.ProcessEnv = process.env): string[] {
  return (env["SHOPIFY_PUBLICATION_IDS"] ?? "").split(",").map((s) => s.trim()).filter(Boolean);
}

async function main(): Promise<void> {
  loadEnv();
  const client = AdminClient.fromEnv(process.env, { log: (m) => console.log(m) });
  const result = await provision(client, {
    store: loadStoreConfig(),
    shipping: loadShippingConfig(),
    publicationIds: publicationIdsFromEnv(),
    log: (m) => console.log(m),
  });
  console.log(`\nprovision done (${client.requests} requests):\n${result.counts.report()}`);
  console.log("\nStorefront API token -> backend/.storefront-token (wpisz do .env jako SHOPIFY_STOREFRONT_TOKEN)");
  if (result.manual.length) console.log(`\nDo zrobienia ręcznie w panelu Shopify:\n${result.manual.map((m) => `  - ${m}`).join("\n")}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
