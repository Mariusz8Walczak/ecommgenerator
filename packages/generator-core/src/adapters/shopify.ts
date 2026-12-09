import type { ShopContext } from "../context.js";
import { compareStrings } from "../fsutil.js";
import { currencyFor, primaryMarket } from "../storefront.js";

/**
 * Shopify backend adapter (PRD-009, showcase shops PRD-012). Shopify is SaaS: backend/ holds Node scripts
 * (zero dependencies) that configure the store through the Admin GraphQL API. Pure: bytes derive from the
 * manifest, the registry and starters/shopify only.
 */
export const SHOPIFY_STARTER = "starters/shopify";

/** Copied verbatim from the starter (generated: verify checks them). test/ (fake Admin API) stays in the factory. */
export const SHOPIFY_COPIED = [
  ".gitignore",
  "content/demo-compatibility.json",
  "content/demo-orders.json",
  "data/README.md",
  "importer/product-mapping.example.json",
  "importer/sample-products.csv",
  "package.json",
  "src/compute-also-bought.ts",
  "src/import-products.ts",
  "src/lib/admin.ts",
  "src/lib/co-purchase.ts",
  "src/lib/compliance.ts",
  "src/lib/config.ts",
  "src/lib/csv.ts",
  "src/lib/env.ts",
  "src/lib/importer.ts",
  "src/lib/metafields.ts",
  "src/lib/money.ts",
  "src/lib/omnibus.ts",
  "src/lib/ops.ts",
  "src/lib/products.ts",
  "src/price-history.ts",
  "src/provision.ts",
  "src/seed-demo-orders.ts",
  "src/seed-demo.ts",
] as const;

/** Copied once from the starter, then owned by the shop team (re-generation never overwrites). */
export const SHOPIFY_USER_COPIED: ReadonlyArray<{ from: string; to: string }> = [
  { from: "importer/product-mapping.example.json", to: "config/product-mapping.json" },
  // PRD-013: job thresholds and compatibility rules are shop data (the storefront reads compatibility.json too)
  { from: "config/compatibility.json", to: "config/compatibility.json" },
  { from: "config/recommendations.json", to: "config/recommendations.json" },
];

/**
 * Admin API access scopes the backend scripts need (write_* implies read_*; verified on a live dev store 2026-12-09).
 * read_locations is optional: without it provision takes the location from the default delivery profile and
 * leaves local pickup as a manual step.
 */
export const SHOPIFY_ADMIN_SCOPES = [
  "write_products",
  "write_inventory",
  "write_publications",
  "write_markets",
  "write_shipping",
  "write_content",
  "write_online_store_pages",
  "write_discounts",
  "read_locations",
] as const;

/** Storefront API (unauthenticated) scopes the storefront token gets from the app. */
export const SHOPIFY_STOREFRONT_SCOPES = [
  "unauthenticated_read_product_listings",
  "unauthenticated_read_product_inventory",
  "unauthenticated_read_product_tags",
  "unauthenticated_read_checkouts",
  "unauthenticated_write_checkouts",
  "unauthenticated_read_content",
] as const;

const COUNTRY_NAMES: Readonly<Record<string, string>> = {
  AT: "Austria", BE: "Belgium", CA: "Canada", CH: "Switzerland", CZ: "Czechia", DE: "Germany", ES: "Spain", FR: "France",
  GB: "United Kingdom", IE: "Ireland", IT: "Italy", NL: "Netherlands", PL: "Poland", US: "United States",
};

const NET_PRICE_COUNTRIES = new Set(["US", "CA"]);

type DemoSet = "electronics" | "jewelry" | "grocery";
const DEMO_BY_NICHE: Readonly<Record<string, DemoSet>> = {
  "consumer-electronics": "electronics",
  electronics: "electronics",
  jewellery: "jewelry",
  jewelry: "jewelry",
  grocery: "grocery",
  food: "grocery",
};

interface Market {
  handle: string;
  name: string;
  countries: string[];
  currency: string;
}

/** One Shopify market per currency: the primary country's market first, then the others by currency. */
export function shopifyMarkets(ctx: ShopContext): Market[] {
  const m = ctx.manifest;
  const { currency: primary, country: base } = primaryMarket(m);
  const countries = [...m.market.countries].map((c) => c.toUpperCase()).sort(compareStrings);
  const byCurrency = new Map<string, string[]>();
  for (const c of countries) {
    const cur = currencyFor(m, c, primary);
    byCurrency.set(cur, [...(byCurrency.get(cur) ?? []), c]);
  }
  const currencies = [...byCurrency.keys()].sort((a, b) => (a === primary ? -1 : b === primary ? 1 : compareStrings(a, b)));
  return currencies.map((cur) => {
    const cs = byCurrency.get(cur)!;
    const single = cs.length === 1 ? cs[0]! : null;
    return {
      handle: single ? single.toLowerCase() : cur === primary ? base.toLowerCase() : cur.toLowerCase(),
      name: single ? (COUNTRY_NAMES[single] ?? single) : `${cur} (${cs.join(", ")})`,
      countries: cs,
      currency: cur,
    };
  });
}

const isPolish = (ctx: ShopContext) => primaryMarket(ctx.manifest).locale.startsWith("pl");

export function shopifyStoreConfig(ctx: ShopContext): Record<string, unknown> {
  const m = ctx.manifest;
  const { currency, country, locale } = primaryMarket(m);
  const countries = [...m.market.countries].map((c) => c.toUpperCase()).sort(compareStrings);
  const pl = isPolish(ctx);
  const display = m.catalog.pricing?.display;
  const pages = pl
    ? [
        { handle: "regulamin", title: "Regulamin", body: "<p>Regulamin sklepu: miejsce na treść klienta (wersja do weryfikacji przez prawnika).</p>" },
        { handle: "polityka-prywatnosci", title: "Polityka prywatności", body: "<p>Polityka prywatności: miejsce na treść klienta (wersja do weryfikacji przez prawnika).</p>" },
      ]
    : [
        { handle: "terms-of-service", title: "Terms of Service", body: "<p>Terms of Service: placeholder for the client's text (draft for legal review).</p>" },
        { handle: "privacy-policy", title: "Privacy Policy", body: "<p>Privacy Policy: placeholder for the client's text (draft for legal review).</p>" },
        { handle: "returns", title: "Returns", body: "<p>Returns and refunds: placeholder for the client's text (draft for legal review).</p>" },
      ];
  return {
    storeName: m.project.name,
    currency,
    baseCountry: country,
    sellingCountries: countries,
    pricesIncludeTax: display === "net" ? false : display === "gross" ? true : !NET_PRICE_COUNTRIES.has(country),
    locale,
    weightUnit: country === "US" ? "POUNDS" : "KILOGRAMS",
    markets: shopifyMarkets(ctx),
    pages,
    discounts: [pl ? { code: "WITAJ10", title: "Powitalny rabat 10%", percentage: 10 } : { code: "WELCOME10", title: "Welcome: 10% off the first order", percentage: 10 }],
    storefrontToken: { title: "ecomm-storefront" },
    demo: DEMO_BY_NICHE[m.catalog.niche] ?? "electronics",
  };
}

/** Seed for config/shipping.json (owner: user): one zone per market, costs are a business decision. */
export function shopifyShippingSeed(ctx: ShopContext): Record<string, unknown> {
  const pl = isPolish(ctx);
  const pickup = ctx.modules.some((x) => x.id === "shipping.pickup");
  const markets = shopifyMarkets(ctx);
  const zones = markets.map((mk, i) => {
    const usd = mk.currency === "USD";
    const methods: Record<string, string>[] = [{ type: "flat_rate", title: pl ? "Kurier" : "Standard", cost: usd ? "7.99" : mk.currency === "PLN" ? "19.99" : "9.99" }];
    if (pickup && i === 0) methods.push({ type: "local_pickup", title: pl ? "Odbiór osobisty" : "Local pickup", cost: "0" });
    const free = i === 0 ? { freeShippingFrom: usd ? "75.00" : mk.currency === "PLN" ? "300.00" : "75.00" } : {};
    return { name: mk.name, countries: mk.countries, currency: mk.currency, methods, ...free };
  });
  return {
    _comment:
      "Plik zespołu sklepu (owner: user): strefy, metody i koszty wysyłki. Generator go nie nadpisuje. Strefę łączymy z rynkiem po krajach, metody po nazwie (title) - zmiana tytułu doda nową metodę. type: flat_rate albo local_pickup (odbiór w głównej lokalizacji). currency: waluta kosztów strefy.",
    shippingZones: zones,
  };
}

export function shopifyReadme(ctx: ShopContext): string {
  const store = shopifyStoreConfig(ctx);
  const markets = store["markets"] as Market[];
  const apps = [...ctx.modules]
    .sort((a, b) => compareStrings(a.id, b.id))
    .filter((mod) => mod.implementations.shopify.support === "app")
    .map((mod) => `- **${mod.label}** (moduł \`${mod.id}\`)${mod.implementations.shopify.note ? ` — ${mod.implementations.shopify.note}` : ""}`);
  const unsupported = [...ctx.modules]
    .sort((a, b) => compareStrings(a.id, b.id))
    .filter((mod) => mod.implementations.shopify.support === "none")
    .map((mod) => `- \`${mod.id}\` — nieobsługiwany na Shopify w tej fabryce`);
  const native = [...ctx.modules]
    .sort((a, b) => compareStrings(a.id, b.id))
    .filter((mod) => mod.implementations.shopify.support === "native" && mod.implementations.shopify.note)
    .map((mod) => `- **${mod.label}** — ${mod.implementations.shopify.note}`);
  const lines = [
    `# Backend Shopify — ${ctx.manifest.project.name}`,
    "",
    "Shopify jest backendem (panel, produkty, koszyk, checkout, płatności, podatki). Klient widzi storefront React (`../storefront`), który czyta katalog przez Storefront API i przekierowuje koszyk do checkoutu Shopify. Ten katalog zawiera skrypty Node 22 (bez zależności) konfigurujące sklep przez Admin GraphQL API `2026-10`.",
    "",
    "## 1. Ręcznie w Shopify (raz)",
    "",
    "1. Sklep: Partner/Dev Dashboard → sklep deweloperski (albo sklep klienta). Konta nie zakłada generator.",
    `2. **Settings → General → Store currency: ${String(store["currency"])}**, jednostka wagi: ${store["weightUnit"] === "POUNDS" ? "lb" : "kg"}. Waluty sklepu nie da się zmienić przez API.`,
    `3. **Settings → Taxes and duties**: ceny ${store["pricesIncludeTax"] ? "**z podatkiem** (All prices include tax)" : "**netto** — wyłącz „Include sales tax in product price and shipping rate”"}.`,
    "4. **Aplikacja** w Dev Dashboard (dev.shopify.com → Apps → Create app; od 2026-01-01 nie da się tworzyć custom apps w panelu sklepu). Wygodnie przez Shopify CLI: `shopify app config link` (wybierz aplikację), wpisz zakresy poniżej do `shopify.app.toml` (`[access_scopes] scopes = \"…\"`), `shopify app deploy` (nowa wersja = Release), potem zainstaluj aplikację w sklepie i zatwierdź zakresy (po każdej zmianie zakresów sklep musi je zatwierdzić ponownie). Aplikacja i sklep muszą być w tej samej organizacji (inaczej `shop_not_permitted`).",
    "5. **Wysyłka do rynków**: lokalizacja magazynu musi wysyłać do krajów każdego rynku — inaczej Storefront API zwraca produkty jako wyprzedane (`MERCHANDISE_OUT_OF_STOCK`) dla kupujących spoza zasięgu wysyłki. Sprawdź w Settings → Shipping and delivery, że rynki z tabeli niżej mają włączoną wysyłkę z tej lokalizacji, i złóż testowy koszyk z adresem w każdym kraju.",
    "",
    "Zakresy Admin API:",
    "",
    "```",
    SHOPIFY_ADMIN_SCOPES.join(","),
    "```",
    "",
    "Zakresy Storefront API (token storefrontu):",
    "",
    "```",
    SHOPIFY_STOREFRONT_SCOPES.join(","),
    "```",
    "",
    "## 2. Sekrety (.env w katalogu głównym repo, nigdy w gicie)",
    "",
    "| Zmienna | Skąd |",
    "|---|---|",
    "| `SHOPIFY_STORE_DOMAIN` | `nazwa.myshopify.com` |",
    "| `SHOPIFY_CLIENT_ID`, `SHOPIFY_CLIENT_SECRET` | Dev Dashboard → aplikacja → Settings. Skrypty same pobierają token (client credentials grant, ważny 24 h). |",
    "| `SHOPIFY_ADMIN_ACCESS_TOKEN` | zamiast pary powyżej: stały token `shpat_…` starej custom app (jeśli sklep ją ma) |",
    "| `SHOPIFY_STOREFRONT_TOKEN` | wypisuje go `npm run provision` (plik `backend/.storefront-token`); typ `public` |",
    "",
    "Opcjonalnie `SHOPIFY_PUBLICATION_IDS` (gid kanałów sprzedaży, po przecinku); domyślnie skrypty publikują produkty w kanale aplikacji — tym, który czyta Storefront API.",
    "",
    "## 3. Provisioning (idempotentny — można uruchamiać wielokrotnie)",
    "",
    "```bash",
    "cd backend",
    "npm run provision        # definicje metafieldów, rynki, wysyłka, odbiór osobisty, strony, kod rabatowy, token Storefront API",
    "npm run seed:demo        # opcjonalnie: 3 produkty demo (fikcyjne marki), w tym jeden w promocji z historią cen",
    "```",
    "",
    "Drugie uruchomienie nie wysyła żadnej mutacji, jeśli nic się nie zmieniło. Na końcu skrypt wypisuje listę kroków ręcznych (np. waluta albo ceny netto/brutto niezgodne z manifestem).",
    "",
    "Rynki z manifestu:",
    "",
    "| Rynek (handle) | Kraje | Waluta |",
    "|---|---|---|",
    ...markets.map((mk) => `| ${mk.name} (\`${mk.handle}\`) | ${mk.countries.join(", ")} | ${mk.currency} |`),
    "",
    "Wysyłka: sklepy z market-driven shipping (`shop.features.marketDrivenShipping`, rollout od 2026-10) dostają stawki na rynkach; pozostałe — w ogólnym profilu dostawy (tam stawki muszą być w walucie sklepu; strefy w innej walucie skrypt zgłasza jako krok ręczny).",
    "",
    "## Pliki",
    "",
    "| Plik | Właściciel | Opis |",
    "|---|---|---|",
    "| `config/store.json` | generator | waluta, kraje, rynki, ceny netto/brutto, strony, kod rabatowy — z manifestu |",
    "| `config/shipping.json` | zespół sklepu | strefy (per rynek), metody i koszty wysyłki |",
    "| `config/product-mapping.json` | zespół sklepu | mapowanie kolumn CSV klienta na pola produktu |",
    "| `src/` | generator | provisioning, import, Omnibus |",
    "| `data/` | — | pliki klienta do importu; poza repo (`.gitignore`) |",
    "",
    "## Import produktów",
    "",
    "Idempotentny po handle (`productSet`): ponowne uruchomienie aktualizuje tylko zmienione produkty, identyfikatory wariantów zostają. Zdjęcia: publiczne URL-e z tekstem alternatywnym (kolumna alt) — zdjęcie bez alt jest pomijane z ostrzeżeniem.",
    "",
    "```bash",
    "npm run import:products -- data/products.csv --dry-run",
    "npm run import:products -- data/products.csv",
    "```",
    "",
    "Przykład formatu: `importer/sample-products.csv` (warianty = wiersze z `Parent SKU`).",
    "",
    "## Omnibus: najniższa cena z 30 dni",
    "",
    "`npm run price-history` zapisuje zmiany cen wariantów (metafield `ecomm.price_history`) i liczy `ecomm.lowest_price_30d` (JSON per waluta, np. `{\"EUR\":12900}`), który storefront pokazuje przy przecenie. Uruchamiaj codziennie (cron albo zaplanowany GitHub Action z sekretami repo) — job jest idempotentny.",
    "",
  ];
  if (native.length) lines.push("## Moduły w panelu Shopify (ręcznie)", "", ...native, "");
  if (apps.length) lines.push("## Aplikacje do instalacji ręcznej (Shopify App Store)", "", ...apps, "");
  if (unsupported.length) lines.push("## Moduły bez wsparcia na Shopify", "", ...unsupported, "");
  return lines.join("\n");
}
