# @ecomm/commerce-client-shopify

`ShopifyCommerceClient implements CommerceClient` (PRD-009 FR-009-01, PRD-011, PRD-012). Storefront React rozmawia z Shopify wyłącznie przez **Storefront API (GraphQL)**, wersja przypięta `SHOPIFY_API_VERSION = "2026-10"`. Checkout jest **hostowany**: koszyk żyje w Cart API Shopify, a „Przejdź do zamówienia” prowadzi na `cart.checkoutUrl` (dostawa, płatność, podatki, aplikacje typu InPost — po stronie Shopify).

```ts
import { ShopifyCommerceClient } from "@ecomm/commerce-client-shopify";

const client = new ShopifyCommerceClient({
  storeDomain: process.env.SHOPIFY_STORE_DOMAIN!,            // xxx.myshopify.com
  storefrontAccessToken: process.env.SHOPIFY_STOREFRONT_TOKEN!,
  tokenType: process.env.SHOPIFY_STOREFRONT_TOKEN_TYPE === "public" ? "public" : "private", // domyślnie private
  country: "US",                                             // domyślnie "PL" -> @inContext(country: PL, language: PL)
  locale: "en-US",                                           // język @inContext + etykiety wbudowane (pl/en)
  buyerIp: () => request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(), // tylko przy tokenie private
  // apiVersion: "2026-10", currency: "USD", pricesIncludeTax: false, capabilities: { reviews: true },
  // fetch, maxScan: 1000, cacheTtlMs: 60_000
});
const eu = client.forMarket({ country: "DE", locale: "en-DE" }); // selektor rynku (Shopify Markets)
```

Zmienne środowiskowe (czyta je `storefront/app/lib/commerce.server.ts`, nie klient): `SHOPIFY_STORE_DOMAIN`, `SHOPIFY_STOREFRONT_TOKEN` (nazwa z PRD-012; alias `SHOPIFY_STOREFRONT_ACCESS_TOKEN` akceptuje test live), `SHOPIFY_STOREFRONT_TOKEN_TYPE`. Bez nich storefront działa na katalogu mock (FR-012-02).

Fakty o API i linki do dokumentacji: `docs/reference/shopify-storefront-api.md`.

## Uwierzytelnienie

| `tokenType` | Nagłówek | Kiedy |
|---|---|---|
| `private` (domyślnie) | `Shopify-Storefront-Private-Token` + `Shopify-Storefront-Buyer-IP` (gdy `buyerIp()` coś zwraca) | serwer (SSR) — nasz przypadek: klient jest singletonem w `commerce.server.ts` |
| `public` | `X-Shopify-Storefront-Access-Token` | token publiczny (np. z kanału Headless), gdy prywatnego nie ma |

Bez `Shopify-Storefront-Buyer-IP` Shopify traktuje cały ruch SSR jak jednego klienta (słabsza ochrona przed botami, wspólny limit). Metapola wymagają tokenu (bez tokenu Storefront API ich nie zwraca).

## Mapowanie

| CommerceClient | Storefront API (operacja) | Uwagi |
|---|---|---|
| (każde wywołanie) | `POST https://{domena}/api/2026-10/graphql.json`, `@inContext(country, language)` | Kraj i język z konfiguracji (`country`, `locale`); ceny, waluta i dostępność są tymi z rynku Shopify Markets. |
| `listCategories`, `getCategory` | `Collections` (`collections(first: 250)`), `CollectionByHandle` | Kategoria = kolekcja, `slug` = `handle`, płaska lista (bez `parentId`). `productCount` liczony przejściem po kursorach kolekcji (Storefront API nie ma licznika), cache `cacheTtlMs`. Max 250 kolekcji. |
| `listProducts` | `CollectionProducts` (`collection.products(filters:)`), `SearchProducts` (`search(types:[PRODUCT], productFilters:)`), `CatalogProducts` (`products`) | Kategoria → kolekcja; `search` → `search()`; inaczej cały katalog. **Paginacja**: API ma tylko kursory i nie ma `totalCount` na `ProductConnection`, więc klient najpierw przechodzi po kursorach (`first: 250`, same `cursor`, bez pól produktu — „walk”), co daje `total` i kursor początku strony N, a potem pobiera stronę (`first: pageSize, after: kursor`). Strona 1 jest pobierana równolegle z „walk”. Limit `maxScan` (domyślnie 1000): przy większym wyniku `total` = 1000. Wynik „walk” w cache `cacheTtlMs` (domyślnie 60 s). |
| sortowanie | `ProductCollectionSortKeys` / `ProductSortKeys` / `SearchSortKeys` | featured → `COLLECTION_DEFAULT` / `BEST_SELLING` / `RELEVANCE`; price-asc/desc → `PRICE` (+`reverse`); newest → `CREATED` / `CREATED_AT` (reverse); name → `TITLE`. `search()` umie tylko `RELEVANCE` i `PRICE` — newest/name w wyszukiwarce = trafność. |
| `getFacets` | `filters` / `productFilters` tych samych operacji (`first: 1`, `withFilters: true`) | Filtry konfiguruje aplikacja Shopify **Search & Discovery** (bez niej lista jest pusta). Kod facetu z `Filter.id`: `filter.v.option.kolor` → `kolor`, `filter.p.vendor` → `marka`, `filter.p.product_type` → `typ`, `filter.p.tag` → `tag`, `filter.p.m.<ns>.<key>` / `filter.v.m.<ns>.<key>` → `<key>`, `filter.v.availability` → `dostepnosc` (tylko wartość „w-magazynie”, jak mock/Woo/Medusa). Wartość = slug etykiety. Swatch: `presentation: SWATCH` lub `swatch.color`. Wybrane wartości są tłumaczone z powrotem na `FilterValue.input` (JSON `ProductFilter`) z cache facetów; nieznane kody/wartości są pomijane. Shopify: wartości jednego filtra łączy OR, różne filtry AND. |
| `getProductsByIds` | `ProductsByIds` (`nodes(ids:)`) | Id produktu = GID `gid://shopify/Product/N`. Kolejność z wejścia; nie-GID i nieznane id pomijane (bez zapytania dla nie-GID — Shopify zwraca błąd „Invalid global id”). |
| `getProduct` | `ProductByHandle` (`product(handle:)`) | Opcje: `options(first: 10){ name optionValues{ name swatch{color} } }`; kod opcji/wartości = slug nazwy (`Drewno`/`Dąb` → `drewno`/`dab`). Opcja `Title / Default Title` (produkt bez wariantów) jest ukrywana. Warianty `variants(first: 250)`, id = GID wariantu, `inStock` = `availableForSale`. Opis: `descriptionHtml` → tekst z akapitami. `categoryIds` = GID kolekcji. `attributes`: `vendor` (marka), `productType` (typ). |
| `getCart` | `Cart` (`cart(id:)`); bez id: `CartCreate` | `Cart.id` = GID koszyka z `?key=` (trafia do ciasteczka). Id, które nie jest GID koszyka (ciasteczko z innego backendu), nieznany albo **już opłacony** koszyk (Shopify zwraca `null`) → pusty, niezapisany koszyk (`id: ""`). |
| `addToCart` | `CartLinesAdd`; bez koszyka / stary koszyk: `CartCreate` (`input: { lines, buyerIdentity: { countryCode } }`) | Ten sam wariant scala się w jedną linię (Shopify). `userErrors` z `field` zawierającym `cartId` → nowy koszyk; inne (`MERCHANDISE_OUT_OF_STOCK`, nieznany wariant) → `ShopifyApiError`. |
| `updateLine`, `removeLine` | `CartLinesUpdate`, `CartLinesRemove` | `quantity < 1` → usunięcie linii. |
| `applyCoupon` | `Cart` + `CartDiscountCodesUpdate` | Mutacja **zastępuje** listę kodów: wysyłamy kody, które już działają (`applicable: true`) + nowy. Nieznany kod wraca z `applicable: false` i nie trafia do `couponCodes` (przy następnym kodzie jest odrzucany). |
| `getShippingMethods`, `getPaymentMethods`, `searchPickupPoints` | — | `[]`: wybór w checkoutcie Shopify. InPost itp. to aplikacje checkoutu Shopify. |
| `setShipping` | `Cart` | No-op, zwraca koszyk. |
| `startCheckout` | `Cart` + `CartBuyerIdentityUpdate` | Przyjmuje też niepełne dane (`Partial<CheckoutInput>`). Uzupełnia `buyerIdentity` (e-mail, kraj, telefon w E.164) — best effort, odrzucona wartość nie blokuje przekierowania. Zwraca `{ kind: "redirect", url: cart.checkoutUrl }`. Pusty/nieznany koszyk → wyjątek. |
| `login`, `register`, `getCustomer`, `listOrders` | — | `null` / wyjątek / `null` / `[]` (patrz „Luki”). |
| `getRecommendations` | `ProductRecommendations` (`productRecommendations(productId, intent: RELATED \| COMPLEMENTARY)`), `ProductsByIds`, `RecommendationCandidates` (`collection.products`) | PRD-013, sekcja „Rekomendacje”. |
| `addLinesToCart` | `CartLinesAdd` / `CartCreate` z wieloma liniami | „Frequently bought together” jednym wywołaniem (FR-013-06); `addToCart` to jego przypadek jednej linii. |
| `getPage` | `PageByHandle` (`page(handle:)`) | Strony Online Store; `body` (HTML) → tekst z akapitami. Błąd GraphQL (np. brak uprawnienia do treści) → `null`. |
| `listPosts` | `Articles` (`articles(first:, sortKey: PUBLISHED_AT, reverse: true)`) | Artykuły ze wszystkich blogów, najnowsze pierwsze. `excerpt` albo pierwszy akapit `contentHtml`. |

### Kwoty
`MoneyV2.amount` to string dziesiętny (`"2490.0"`, `"7.9"`, `"10.53"`). `decimalToMinor` przesuwa przecinek na zapisie tekstowym (zaokrąglenie połówek od zera na 3. miejscu) — żadnego `x * 100` na floatach. Waluta = `currencyCode` (z rynku w `@inContext`).

Koszyk:
- linia: `unitPrice` = `cost.amountPerQuantity` (cena przed rabatami), `total = unitPrice × quantity`;
- `subtotal` = suma linii; `discount` = `subtotal − cost.totalAmount` (rabaty liniowe i na zamówienie, nigdy < 0); `total = subtotal − discount`;
- `shipping` i `deposits` nie występują (wybór dostawy i kaucja — patrz „Luki”);
- rynek z cenami netto (US): `totalAmount` może zawierać szacowany podatek (> subtotal) — pokazujemy subtotal, a podatek dolicza checkout; `capabilities.pricesIncludeTax === false` włącza w szablonie dopisek „podatek przy finalizacji”;
- `checkoutUrl` (pole opcjonalne `Cart`, dodane w storefront-kit) — szablon linkuje do niego bezpośrednio.

## Capabilities

| Flaga | Wartość | Dlaczego |
|---|---|---|
| `checkout` | `"hosted"` | checkout Shopify (FR-009-01) — nie da się nadpisać |
| `coupons` | `true` | `cartDiscountCodesUpdate` |
| `customerAccounts` | `false` | nowe konta klientów to osobne **Customer Account API** (OAuth, PKCE, domena konta) — poza v1; stare `customerAccessTokenCreate` działa tylko dla „legacy customer accounts” |
| `wishlist`, `compare` | `false` | FR-009-05: Shopify nie ma ich natywnie (metafield klienta wymaga kont); UI je ukrywa |
| `reviews` | `false` | ocena jest mapowana ze standardowych metapól `reviews.rating`/`reviews.rating_count`, gdy są; włącz `capabilities: { reviews: true }`, gdy sklep ma aplikację opinii |
| `b2bPrices` | `false` | B2B w Shopify = plan Plus (ostrzeżenie z reguł, PRD-009 FR-009-04) |
| `recommendations` | `true` | `getRecommendations` (PRD-013) |
| `pricesIncludeTax` | `false` dla US/CA, `true` dla reszty | nadpisanie opcją `pricesIncludeTax` |

## Kontrakt metapól (backend `starters/shopify`)

Źródło prawdy w kodzie: `SHOPIFY_METAFIELDS` (`src/metafields.ts`, eksportowane z pakietu) — backend tworzy z niego definicje metapól (`metafieldDefinitionCreate`) z **`access.storefront: PUBLIC_READ`** (inaczej Storefront API zwraca `null`). Kwoty: liczby całkowite w jednostkach drobnych (grosze, centy).

| Właściciel | Namespace.key | Typ Shopify | → |
|---|---|---|---|
| wariant | `ecomm.lowest_price_30d` | `json` | Omnibus: `{"EUR": 12900}` / `{"PLN": 259000, "EUR": 59900}` (wartość per waluta rynku); goła liczba całkowita też działa (= waluta ceny). `Variant/ProductSummary.lowestPrice30d`, tylko gdy wariant ma `compareAtPrice` w tej walucie. |
| wariant | `ecomm.deposit` | `number_integer` | `Variant.deposit` (kaucja/szt.; przyjmuje też mapę walut jak wyżej) — **tylko informacja w UI** |
| wariant | `ecomm.lead_time_days` | `number_integer` | `Variant.leadTimeDays`, etykieta `made-to-order` |
| produkt | `ecomm.summary` | `multi_line_text_field` | `Product.summary` (gdy brak: pierwszy akapit opisu, max 200 znaków) |
| produkt | `ecomm.subtitle` | `single_line_text_field` | `ProductSummary.subtitle` |
| produkt | `ecomm.badges` | `list.single_line_text_field` | `new`, `bestseller`, `made-to-order`, `seasonal`, `chilled` (`sale` liczy się sam z `compareAtPrice`, nieznane pomijane) |
| produkt | `ecomm.specs` | `json` | `[{"label":"Wymiary","value":"160 × 90 cm"}]` → `Product.specs` |
| produkt | `ecomm.food_info` | `json` | obiekt `FoodInfo` (storefront-kit) → `Product.foodInfo` |
| produkt | `ecomm.related` | `list.product_reference` | `Product.relatedIds` (GID produktów) |
| produkt | `ecomm.also_bought` | `list.product_reference` | „Customers also bought” / „Frequently bought together”; zapisuje **wyłącznie** job `compute-also-bought` (agregaty par z zamówień) |
| produkt | `ecomm.pairs_with` | `list.product_reference` | ręczne „Pairs well with” / „Complete the set” (ma pierwszeństwo przed `COMPLEMENTARY`) |
| produkt | `ecomm.compatibility` | `json` | atrybuty dla reguł kompatybilności, np. `{"chargerIncluded":false,"minW":20,"usbPd":true}` / `{"type":"charger","connector":"usb-c","maxW":65,"usbPd":true}` |
| produkt | `reviews.rating` | `rating` (standard Shopify) | `rating.average` (z `count` > 0) |
| produkt | `reviews.rating_count` | `number_integer` (standard Shopify) | `rating.count` |

Natywne pola Shopify zamiast metapól: cena promocyjna = `compareAtPrice` wariantu; **cena jednostkowa** (UE) = `unitPrice` + `unitPriceMeasurement` wariantu (Admin: „Unit price”), etykieta np. `kg`, `100 g`, `l`; swatch = `optionValues.swatch.color` (Shopify „category metafields”/swatche opcji).

## Rekomendacje (PRD-013, ADR-011)

`getRecommendations({ intent, productId | cartId [+ cartLineIds], limit })` → `{ items, source }`. Etykietę widżetu wybiera szablon wyłącznie ze `source`.

| intent | Źródło | source |
|---|---|---|
| `related` | `productRecommendations(intent: RELATED)` (Shopify miesza sprzedaż i podobieństwo, więc etykieta „You may also like”) | `related` |
| `complementary` | `ecomm.pairs_with`, a gdy puste: `productRecommendations(intent: COMPLEMENTARY)` (konfiguracja w Search & Discovery) | `complementary` |
| `alsoBought` | `ecomm.also_bought` (job w `backend/`) | `alsoBought` |
| `compatible` | `ecomm.compatibility` produktu + reguły (`compatibility`, w sklepie `backend/config/compatibility.json`); kandydaci z kolekcji reguły (max 100) | `compatible` |
| `buyAgain` | — (brak kont klientów) | `buyAgain`, zawsze pusto |

- Filtry (FR-013-05): bez samego produktu, bez zawartości koszyka (`cartId`), bez `availableForSale: false`. Rynek: `@inContext(country)` — produkt nieopublikowany na rynku daje `null` w `productRecommendations`/`nodes`, a dostępność jest per rynek.
- Koszyk: ziarnem są linie koszyka (max 3 produkty), listy łączone round-robin.
- Cache SSR (NFR-013-02): niefiltrowana lista per rynek + intencja + produkt, `recommendationsTtlMs` (domyślnie 10 min); filtr koszyka po cache. Przeterminowane wpisy są usuwane.

## Testy

- `src/shopify-client.contract.test.ts` — wspólny kontrakt (`@ecomm/storefront-kit/contract`, gałąź `hosted`) + specyfika Shopify, na **wykonującym fake'u**: `test/fake-storefront-api.ts` uruchamia każdy dokument GraphQL klienta przez `graphql-js` na podzbiorze schematu Storefront API przepisanym z dokumentacji 2026-10. Literówka w polu, zły typ argumentu, brak zmiennej, nieznana wartość enuma albo brak `@inContext` kończą się błędem GraphQL jak na Shopify. Fake modeluje też: 401 ze stringiem `errors`, kursory i limit `first ≤ 250`, `filters` z JSON `input` (OR w grupie / AND między grupami), kwoty dziesiętne, scalanie linii, `discountCodes.applicable`, koszyk po checkoutcie (`null`), `userErrors` z `field`.
- `src/mapping.test.ts` — kwoty, metapola walutowe, HTML→tekst, fasety, koszyk.
- `src/shopify-client.live.test.ts` — opt-in na prawdziwym sklepie:
  `SHOPIFY_STORE_DOMAIN=xxx.myshopify.com SHOPIFY_STOREFRONT_TOKEN=… npx vitest run packages/commerce-clients/shopify`
  (opcjonalnie `SHOPIFY_STOREFRONT_TOKEN_TYPE`, `SHOPIFY_COUNTRY=US`, `SHOPIFY_LOCALE`, `SHOPIFY_PRODUCT_HANDLE`, `SHOPIFY_COLLECTION_HANDLE`, `SHOPIFY_VARIANT_ID`, `SHOPIFY_COUPON`; bez nich test sam znajduje kolekcję, produkt i dostępny wariant). Tworzy tylko koszyki.

## Luki (świadome)

| Luka | Skutek | Obejście / plan |
|---|---|---|
| **Kaucja** (`ecomm.deposit`) | checkout Shopify jej nie doliczy bez Shopify Functions (Cart Transform / opłaty — Plus / aplikacja) | kaucja pokazywana na karcie produktu; `Cart.deposits` puste. Dla sklepów z kaucją: produkt „Kaucja” dodawany jako linia albo aplikacja. |
| Konta klientów | `customerAccounts: false` | Customer Account API (OAuth) — osobne zadanie; link „Moje konto” może prowadzić do `https://shopify.com/<shop-id>/account`. |
| Filtry katalogu bez kategorii/wyszukiwania | root `products()` nie ma argumentu `filters` i nie zwraca facetów | filtry działają w kolekcjach i wyszukiwarce; strona „wszystkie produkty” = kolekcja `all` (Shopify tworzy ją automatycznie, `/kategoria/all`). |
| Facet ceny | `PRICE_RANGE` Shopify to jeden zakres bez liczników — pomijany | do dodania jako suwak, gdy szablon go dostanie. |
| `total` > `maxScan` | `total` obcięty do 1000, ostatnie strony niedostępne | zwiększ `maxScan` (koszt: 1 zapytanie / 250 produktów, cache). |
| Wyszukiwarka: sort „najnowsze”/„nazwa” | `search()` ma tylko `RELEVANCE`/`PRICE` | fallback na trafność. |
| „Buy again” | wymaga Customer Account API (`customerAccounts: false`) | intencja `buyAgain` zwraca pustą listę; widżet ukryty. |
| Paczkomaty, płatności PL | w checkoutcie Shopify (aplikacje z App Store, instalacja ręczna — checklista) | — |
| Kolekcje > 250, zagnieżdżenie kategorii | lista płaska, max 250 | menu Shopify (`menu(handle:)`) jako źródło drzewa — później. |
