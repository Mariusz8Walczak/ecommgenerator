# starters/shopify — backend Shopify (dla fabryki)

Skrypty Node 22 (type stripping, zero zależności) konfigurujące sklep Shopify przez Admin GraphQL API `2026-10`.
Generator kopiuje `src/`, `importer/`, `data/README.md`, `package.json`, `.gitignore` do `backend/` sklepu
(lista `SHOPIFY_COPIED` w `packages/generator-core/src/adapters/shopify.ts`); `config/store.json` i
`config/shipping.json` generuje z manifestu (pliki tutaj to tylko przykład do testów). `test/` zostaje w fabryce.
Instrukcja dla zespołu sklepu: `backend/README.md` (generowany). Fakty o API: `docs/reference/shopify-admin-api.md`.

| Skrypt | Co robi |
|---|---|
| `npm run provision` | definicje metafieldów, rynki, wysyłka (market-driven albo profil), odbiór osobisty, strony, kod rabatowy, token Storefront API; lista kroków ręcznych |
| `npm run seed:demo` | 3 produkty demo (fikcyjne marki) dla zestawu `electronics` / `jewelry` / `grocery` z `config/store.json` |
| `npm run import:products -- plik.csv [--dry-run]` | import CSV przez `productSet`, idempotentny po handle; zdjęcia tylko z alt |
| `npm run price-history` | Omnibus: historia cen + `ecomm.lowest_price_30d` (JSON per waluta); codziennie |
| `npm run seed:demo-orders [-- --dry-run] [--set electronics]` | PRD-013 FR-013-09: zamówienia testowe z `content/demo-orders.json` + atrybuty kompatybilności z `content/demo-compatibility.json`. **Tylko dev store** (`shop.plan.partnerDevelopment`), inaczej odmowa. Idempotentny po `sourceIdentifier`, tempo ≤ 5 zamówień/min (limit dev store) |
| `npm run recs:also-bought [-- --dry-run]` | PRD-013 FR-013-03/04: job „Customers also bought” — zamówienia z `windowDays` (bulk operation), pary ≥ `minSupport`, ranking po lift (remis: handle), top K do `ecomm.also_bought`. Zapisuje tylko agregaty (GID produktów). Konfiguracja `config/recommendations.json`; cron w CI (codziennie) |

Rekomendacje (PRD-013) — uprawnienia aplikacji Admin API ponad `SHOPIFY_ADMIN_SCOPES`: `read_orders` (job; okno > 60 dni wymaga też `read_all_orders`), `write_orders` (seed zamówień demo), `write_customers` (tylko gdy koszyk demo ma `customerEmail`). Zamówienia testowe liczą się w jobie wyłącznie na dev store. `config/compatibility.json` czyta storefront (`commerce.server.ts`, reguła „Compatible accessories”, FR-013-07).

Wszystkie skrypty są idempotentne: drugie uruchomienie bez zmian nie wysyła mutacji (testy to sprawdzają).

## Testy i fake Admin API

```bash
npx vitest run starters/shopify/test        # z katalogu fabryki
cd starters/shopify && ../../node_modules/.bin/tsc -p tsconfig.json
```

`test/fake-admin.ts` modeluje semantykę użytych operacji (upsert `productSet`, `TAKEN`, THROTTLED, publikacje,
rynki, oba modele wysyłki). Serwer HTTP do sprawdzenia end-to-end wygenerowanego `backend/`:

```bash
node --experimental-strip-types test/fake-admin-server.ts 4591 --market-driven
# w drugim terminalu, w backend/ sklepu:
SHOPIFY_STORE_DOMAIN=fake-store.myshopify.com SHOPIFY_ADMIN_ACCESS_TOKEN=shpat_fake \
SHOPIFY_ADMIN_API_URL=http://127.0.0.1:4591/admin/api/2026-10/graphql.json npm run provision
```

## Zmiana operacji GraphQL

Każdą zmianę w `src/lib/ops.ts` waliduj względem prawdziwego schematu: introspekcja z
`https://shopify.dev/admin-graphql-direct-proxy/2026-10`, `buildClientSchema(…, { assumeValid: true })` z `graphql@17`
i `validate()` każdej operacji; zmienne z `fake-admin-server.ts --dump calls.json` sprawdzaj `getVariableValues`.
Nowa operacja wymaga metody `op<Nazwa>` w fake (test „the fake implements every operation”).
