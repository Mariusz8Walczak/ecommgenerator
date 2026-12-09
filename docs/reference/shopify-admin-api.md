# Shopify Admin GraphQL API — fakty dla backendu Shopify (starters/shopify)

Stan sprawdzony 2026-12-09 w dokumentacji shopify.dev oraz introspekcją schematu `2026-10` (publiczny proxy
`https://shopify.dev/admin-graphql-direct-proxy/2026-10`). Wszystkie 26 operacji z `starters/shopify/src/lib/ops.ts`
i zmienne, które skrypty faktycznie wysyłają (223 wywołania w scenariuszach testowych), walidują się względem tego schematu.

## Wersja i endpoint

- Najnowsza stabilna wersja: **2026-10** (2027-01 to release candidate). Wersje kwartalne, wsparcie co najmniej 12 miesięcy. Wersję przypinamy w `ADMIN_API_VERSION` — <https://shopify.dev/docs/api/usage/versioning>
- Endpoint: `POST https://{sklep}.myshopify.com/admin/api/2026-10/graphql.json`, nagłówek `X-Shopify-Access-Token`.

## Uwierzytelnienie

- Od **2026-01-01** nie da się tworzyć nowych custom apps w panelu sklepu. Nowe aplikacje tworzy się w **Dev Dashboard** (dev.shopify.com), wersja aplikacji ma zakresy, potem Release i instalacja na sklepie.
- Token dla skryptów: **client credentials grant** — `POST https://{sklep}.myshopify.com/admin/oauth/access_token`, form-urlencoded `grant_type=client_credentials&client_id=…&client_secret=…`. Token ważny 24 h (`expires_in: 86399`). Działa tylko, gdy aplikacja i sklep są w tej samej organizacji, w przeciwnym razie błąd `shop_not_permitted` — <https://shopify.dev/docs/apps/build/authentication-authorization/access-tokens/client-credentials-grant>
- Stare custom apps (utworzone w panelu przed 2026) działają dalej ze stałym tokenem `shpat_…` — <https://shopify.dev/docs/apps/build/authentication-authorization/access-tokens/generate-app-access-tokens-admin>
- Skrypty: `SHOPIFY_ADMIN_ACCESS_TOKEN` (jeśli jest) albo para `SHOPIFY_CLIENT_ID` / `SHOPIFY_CLIENT_SECRET`.

## Limity (leaky bucket, punkty kosztu zapytania)

| Plan | Odnawianie | Pojemność |
|---|---|---|
| Standard | 100 pkt/s | 2000 |
| Advanced | 200 pkt/s | 4000 |
| Plus | 1000 pkt/s | 20000 |

Jedno zapytanie maksymalnie 1000 pkt, tablice wejściowe maksymalnie 250 elementów. Stan kubełka w `extensions.cost.throttleStatus`; przekroczenie to błąd `THROTTLED`. Klient (`src/lib/admin.ts`) czeka `(requestedQueryCost − currentlyAvailable) / restoreRate` (minimum 250 ms), ponawia 429 (Retry-After), 5xx i błędy sieci — <https://shopify.dev/docs/apps/build/apis/graphql-admin/rate-limits>

## Zakresy (access scopes)

Admin API: `write_products, write_inventory, write_publications, write_markets, write_shipping, write_content, write_online_store_pages, write_discounts` (każdy `write_*` daje też `read_*`) + opcjonalnie `read_locations`. Bez `read_locations` widać tylko `Location.id` (pola `name`, `isActive`, `localPickupSettingsV2` zwracają ACCESS_DENIED) — provision bierze wtedy lokalizację z domyślnego profilu dostawy i zostawia odbiór osobisty jako krok ręczny.
Storefront API (token storefrontu): `unauthenticated_read_product_listings, unauthenticated_read_product_inventory, unauthenticated_read_product_tags, unauthenticated_read_checkouts, unauthenticated_write_checkouts, unauthenticated_read_content`.
`read_price_rules` / `write_price_rules` usunięte w 2026-10 — rabaty przez `DiscountCodeNode` (`read_discounts`). — <https://shopify.dev/docs/api/usage/access-scopes>

## Operacje używane przez skrypty

| Cel | Operacja | Uwagi |
|---|---|---|
| Produkty (upsert) | `productSet(identifier: {handle})` | Listy (warianty, metafieldy, kolekcje) są **zastępowane** — czego nie wyślesz, zostanie usunięte. Do 2048 wariantów. Skrypt zachowuje id wariantów po SKU. <https://shopify.dev/docs/api/admin-graphql/latest/mutations/productSet> |
| Odczyt po handle | `productByIdentifier`, `collectionByIdentifier` | |
| Definicje metafieldów | `metafieldDefinitionCreate` / `Update` z `access.storefront: PUBLIC_READ` | Bez PUBLIC_READ Storefront API zwraca `null`. Duplikat = `TAKEN`. <https://shopify.dev/docs/api/admin-graphql/latest/mutations/metafieldDefinitionCreate> |
| Metafieldy | `metafieldsSet` (max 25 na wywołanie), `metafieldsDelete` | |
| Publikacja | `publishablePublish` w publikacji `currentAppInstallation.publication` | Produkt musi być opublikowany w kanale aplikacji, inaczej nie widać go w Storefront API. Wymaga `write_publications`. <https://shopify.dev/docs/api/admin-graphql/latest/mutations/publishablePublish> |
| Token Storefront API | `storefrontAccessTokenCreate`, lista `shop.storefrontAccessTokens` | Token publiczny, maks. 100 na sklep. <https://shopify.dev/docs/api/admin-graphql/latest/mutations/storefrontAccessTokenCreate> |
| Strony | `pageCreate`, `pages(query: "handle:…")` | <https://shopify.dev/docs/api/admin-graphql/latest/mutations/pageCreate> |
| Kod rabatowy | `discountCodeBasicCreate` (`context: {all: ALL}`, `percentage: 0.1`), `codeDiscountNodeByCode` | Kod porównywany bez wielkości liter. <https://shopify.dev/docs/api/admin-graphql/latest/mutations/discountCodeBasicCreate> |
| Rynki | `marketCreate`, `marketUpdate` (`conditions.conditionsToAdd`) | `read_markets` + `write_markets`. <https://shopify.dev/docs/api/admin-graphql/latest/mutations/marketCreate> |
| Wysyłka (nowy model) | `marketUpdate(input.delivery.shipping)` z `optionDefinitionsToCreate/ToUpdate`, `flatRate {name, currency, rateGroups, freeDeliveryMinimumValue}` | Patrz niżej. |
| Wysyłka (stary model) | `deliveryProfileUpdate` (`locationGroupsToUpdate`, `zonesToCreate/ToUpdate`, `priceConditionsToCreate` GREATER_THAN_OR_EQUAL_TO) | <https://shopify.dev/docs/api/admin-graphql/latest/mutations/deliveryProfileUpdate> |
| Odbiór osobisty | `locationLocalPickupEnable` | |

## Market-driven shipping (zmiana 2026-07 / 2026-10)

Od API 2026-07 stawki wysyłki mogą żyć na rynkach (`Market.delivery`). Shopify przełącza sklepy od 2026-10-01, wszystkie do 2027-07-01; flaga `shop.features.marketDrivenShipping`. **Na przełączonych sklepach zapis do starych profili dostawy zwraca sukces, ale nic nie zmienia** — dlatego provision czyta flagę i wybiera ścieżkę. W starym modelu stawki strefy muszą być w walucie sklepu (inne waluty provision zgłasza jako krok ręczny). — <https://shopify.dev/changelog/market-driven-delivery-profiles-admin-api>

## Tylko w panelu (API nie zmienia)

- Waluta sklepu, „ceny zawierają podatek” (`taxesIncluded`), jednostka wagi — pola `Shop` są tylko do odczytu; provision porównuje je z manifestem i wypisuje kroki ręczne.
- Shopify Payments (tryb testowy), Shopify Tax (rejestracje / nexus w USA), aplikacje z App Store.
- Polityki sklepu (`shopPolicyUpdate` istnieje, ale treść należy do klienta — zostawiamy ręcznie).

## Metafieldy (kontrakt ze storefrontem)

Źródło prawdy: `SHOPIFY_METAFIELDS` w `packages/commerce-clients/shopify/src/metafields.ts`; starter ma kopię
(`starters/shopify/src/lib/metafields.ts`), zgodność pilnuje test `packages/generator-core/src/shopify.test.ts`.
Wszystkie w przestrzeni `ecomm`, storefront `PUBLIC_READ`; dodatkowo `ecomm.price_history` (json, storefront `NONE`).
`ecomm.lowest_price_30d` to **json per waluta** w jednostkach drobnych, np. `{"USD":4508}` albo `{"EUR":12900,"USD":13900}`; job price-history aktualizuje wpis waluty sklepu i zostawia pozostałe.

## Ustalenia ze sklepu deweloperskiego (live, 2026-12-09)

- Aplikacja z Dev Dashboard (konfiguracja przez Shopify CLI `shopify app config link` / `shopify app deploy`) **nie jest kanałem sprzedaży**: `currentAppInstallation.publication` = `null`. Provision publikuje wtedy w publikacji „Online Store” (lub `SHOPIFY_PUBLICATION_IDS`); token Storefront utworzony przez tę aplikację widzi tak opublikowane produkty (sprawdzone).
- Zmiana zakresów w nowej wersji aplikacji wymaga ponownego zatwierdzenia w sklepie; do tego czasu token z client credentials ma stare zakresy.
- 2026-10 nie ma mutacji `shopUpdate`: waluta sklepu, „ceny zawierają podatek” i jednostka wagi są tylko w panelu (provision wypisuje kroki ręczne). Per-rynek istnieją `currencySettings` i `priceInclusions` na `Market`.
- Rynki utworzone przez `marketCreate` z `delivery.shipping` dostają stawki, ale dostępność towaru dla kupującego zależy od tego, czy lokalizacja wysyła do jego kraju: przy profilu z jedną strefą „Domestic” (PL) koszyk dla US/DE/CA zwraca `MERCHANDISE_OUT_OF_STOCK` (także dla produktów przykładowych Shopify) — krok w panelu.
- Ceny produktów zapisuje się w walucie sklepu; ceny w innych walutach rynków liczy Shopify (kurs) lub cennik rynku.
