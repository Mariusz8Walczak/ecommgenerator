# Shopify Storefront API — fakty dla `@ecomm/commerce-client-shopify`

Zweryfikowane w dokumentacji Shopify 2026-12-09. Klient: `packages/commerce-clients/shopify` (README z mapowaniem). Gdy coś się nie zgadza z zachowaniem prawdziwego sklepu, wygrywa sklep — popraw ten plik, fake (`test/fake-storefront-api.ts`) i klienta razem.

## Wersja i endpoint
- **Najnowsza stabilna: `2026-10`** (wydana 2026-10-01, wspierana do 2027-10-16). Stabilne też `2026-07`, `2026-01`; `2027-01` to release candidate. Nowa wersja co kwartał, każda wspierana ≥ 12 miesięcy, ≥ 9 miesięcy zakładki. Klient przypina `SHOPIFY_API_VERSION = "2026-10"` (opcja `apiVersion` nadpisuje). Przegląd wersji przed 2027-10. — <https://shopify.dev/docs/api/usage/versioning>
- Endpoint: `POST https://{sklep}.myshopify.com/api/2026-10/graphql.json` (tylko POST). — <https://shopify.dev/docs/api/storefront>

## Uwierzytelnienie i limity (<https://shopify.dev/docs/api/storefront>)
- Token **publiczny**: nagłówek `X-Shopify-Storefront-Access-Token` (przeglądarka/aplikacje mobilne; tworzony m.in. przez Admin API `storefrontAccessTokenCreate`).
- Token **prywatny**: nagłówek `Shopify-Storefront-Private-Token` (serwer, nie może trafić do przeglądarki). Przy ruchu kupujących wysyłamy `Shopify-Storefront-Buyer-IP` (wielkość liter ma znaczenie) — inaczej ochrona przed botami i throttling działają na IP serwera.
- Bez tokenu („tokenless”) działają produkty, kolekcje, wyszukiwanie, strony/blogi i koszyk, limit złożoności zapytania 1000; **metapola, tagi produktów, menu, klienci wymagają tokenu**.
- Tworzenie checkoutu jest limitowane na minutę (błąd `Throttled`). Maks. 100 aktywnych tokenów Storefront na aplikację i sklep.
- Błędy autoryzacji (401) mają `errors` jako **string**, nie listę — klient obsługuje oba kształty.

## Kontekst rynku: `@inContext`
- `query … @inContext(country: US, language: EN)`; argumenty: `country: CountryCode`, `language: LanguageCode`, `buyer: BuyerInput`, `visitorConsent` (nowsze). Kraj wybiera rynek Shopify Markets (waluta, ceny, dostępność). Klient wysyła `@inContext(country: $country, language: $language)` w **każdej** operacji. (Strona dyrektywy `…/directives/inContext` zwracała 404; źródło: sekcja „Directives” na <https://shopify.dev/docs/api/storefront>.)

## Katalog
- `products(first, after, sortKey: ProductSortKeys = ID, reverse, query)` → `ProductConnection { edges{cursor node} nodes pageInfo filters }`. **Brak argumentu filtrów i brak `totalCount`.** `ProductSortKeys`: BEST_SELLING, CREATED_AT, ID, PRICE, PRODUCT_TYPE, RELEVANCE, TITLE, UPDATED_AT, VENDOR. — <https://shopify.dev/docs/api/storefront/latest/queries/products>, <https://shopify.dev/docs/api/storefront/latest/enums/ProductSortKeys>
- `collection(handle|id).products(first, after, sortKey: ProductCollectionSortKeys = COLLECTION_DEFAULT, reverse, filters: [ProductFilter!])`. `ProductCollectionSortKeys`: BEST_SELLING, COLLECTION_DEFAULT, CREATED, ID, MANUAL, PRICE, RELEVANCE, TITLE. Brak licznika produktów. — <https://shopify.dev/docs/api/storefront/latest/queries/collection>, <https://shopify.dev/docs/api/storefront/latest/enums/ProductCollectionSortKeys>
- `search(query: String!, first, after, sortKey: SearchSortKeys = RELEVANCE, reverse, types: [SearchType!], productFilters: [ProductFilter!] (≤ 250), unavailableProducts, prefix)` → `SearchResultItemConnection { edges nodes pageInfo productFilters totalCount (≤ 1000) }`; węzły to unia (`... on Product`). `SearchSortKeys`: PRICE, RELEVANCE. — <https://shopify.dev/docs/api/storefront/latest/queries/search>
- `ProductFilter`: `available`, `category`, `price: PriceRangeFilter{min,max}`, `productMetafield`, `productType`, `productVendor`, `tag`, `taxonomyMetafield`, `variantMetafield`, `variantOption{name,value}`. — <https://shopify.dev/docs/api/storefront/latest/input-objects/ProductFilter>
- `Filter { id, label, type: FilterType (LIST | PRICE_RANGE | BOOLEAN), presentation, values: [FilterValue] }`, `FilterValue { id, label, count, input: JSON!, swatch, image }` — `input` to gotowy `ProductFilter` do następnego zapytania. Filtry ustawia się w aplikacji Search & Discovery. — <https://shopify.dev/docs/api/storefront/latest/objects/Filter>, <https://shopify.dev/docs/api/storefront/latest/objects/FilterValue>
- Paginacja wyłącznie kursorowa (`first`/`after`, max 250). Nasz `ProductQuery` używa numerów stron — mapowanie przez przejście po kursorach (README klienta, „listProducts”).
- `Product`: `handle`, `title`, `descriptionHtml`, `vendor`, `productType`, `availableForSale`, `featuredImage`, `images(first)`, `options(first){ name optionValues{ name swatch{ color image } } }`, `priceRange`, `compareAtPriceRange`, `variants(first)`, `collections(first)`, `metafields(identifiers: [{namespace, key}]) → [Metafield]!` (null dla brakujących, ≤ 250, wymaga tokenu). — <https://shopify.dev/docs/api/storefront/latest/objects/Product>, <https://shopify.dev/docs/api/storefront/latest/objects/ProductOptionValue>
- `ProductVariant`: `price: MoneyV2!`, `compareAtPrice`, `availableForSale`, `quantityAvailable` (token + uprawnienie), `sku`, `selectedOptions`, `unitPrice`, `unitPriceMeasurement { referenceValue, referenceUnit, quantityValue, quantityUnit }`, `image`. `priceV2`/`compareAtPriceV2` przestarzałe. — <https://shopify.dev/docs/api/storefront/latest/objects/ProductVariant>, <https://shopify.dev/docs/api/storefront/latest/objects/UnitPriceMeasurement>
- `MoneyV2 { amount: Decimal (string), currencyCode }`.

## Rekomendacje (PRD-013)
- `productRecommendations(productId: ID, productHandle: String, intent: ProductRecommendationIntent = RELATED): [Product!]` — do 10 produktów. `null`, gdy produkt nie istnieje albo nie jest opublikowany w storefroncie, a z `@inContext` także gdy nie jest opublikowany na rynku kupującego; `[]`, gdy opublikowany, ale bez rekomendacji. — <https://shopify.dev/docs/api/storefront/2026-10/queries/productRecommendations>
- `ProductRecommendationIntent`: `RELATED` („a mix of products that are similar or complementary”, sekcja typu „You may also like”), `COMPLEMENTARY` („complementary to a product”, „Pair it with”; konfiguruje sprzedawca w aplikacji Search & Discovery). — <https://shopify.dev/docs/api/storefront/2026-10/enums/ProductRecommendationIntent>
- RELATED Shopify generuje z danych sprzedaży, opisów i kolekcji, więc to **nie** jest czyste „inni kupili też” (ADR-011).

## Koszyk (Cart API)
- `Cart { id, checkoutUrl: URL!, totalQuantity, cost: CartCost, discountCodes: [CartDiscountCode{code, applicable}], buyerIdentity, lines(first): BaseCartLineConnection }`. `Cart.estimatedCost` i `Cart.discountAllocations` przestarzałe. — <https://shopify.dev/docs/api/storefront/latest/objects/Cart>, <https://shopify.dev/docs/api/storefront/latest/objects/CartDiscountCode>
- `CartCost { subtotalAmount, totalAmount, checkoutChargeAmount, *Estimated }`; `totalTaxAmount`, `totalDutyAmount` przestarzałe. — <https://shopify.dev/docs/api/storefront/latest/objects/CartCost>
- `CartLine { id, quantity, merchandise (unia → ProductVariant), cost: CartLineCost { amountPerQuantity, compareAtAmountPerQuantity, subtotalAmount (przed rabatami linii), totalAmount } }`. — <https://shopify.dev/docs/api/storefront/latest/objects/CartLine>, <https://shopify.dev/docs/api/storefront/latest/objects/CartLineCost>
- Mutacje (payload: `cart`, `userErrors: [CartUserError{field, message, code}]`, `warnings`): `cartCreate(input: CartInput)`, `cartLinesAdd(cartId, lines ≤ 250)`, `cartLinesUpdate(cartId, lines)`, `cartLinesRemove(cartId, lineIds)`, `cartDiscountCodesUpdate(cartId, discountCodes)` — **zastępuje** listę kodów (`[]` czyści), `cartBuyerIdentityUpdate(cartId, buyerIdentity)`. — <https://shopify.dev/docs/api/storefront/latest/mutations/cartCreate> (i sąsiednie strony mutacji), <https://shopify.dev/docs/api/storefront/latest/objects/CartUserError>
- Checkout: przekierowanie na `cart.checkoutUrl`. Po złożeniu zamówienia koszyk przestaje być dostępny (`cart(id)` → `null`).

## Treści
- `page(handle|id) { handle, title, body: HTML!, bodySummary, seo }`. — <https://shopify.dev/docs/api/storefront/latest/queries/page>
- `articles(first, after, query, sortKey: ArticleSortKeys = ID, reverse)`; `ArticleSortKeys`: AUTHOR, BLOG_TITLE, CREATED_AT, ID, PUBLISHED_AT, RELEVANCE, TITLE, UPDATED_AT. `Article { handle, title, excerpt, excerptHtml, contentHtml, publishedAt, image, authorV2 }` (`author` przestarzałe). — <https://shopify.dev/docs/api/storefront/latest/queries/articles>, <https://shopify.dev/docs/api/storefront/latest/enums/ArticleSortKeys>, <https://shopify.dev/docs/api/storefront/latest/objects/Article>

## Konta klientów
- `customerAccessTokenCreate` w Storefront API jest „for legacy customer accounts only” (tokeny wygasają, `customerAccessTokenRenew`). Nowe konta to osobne **Customer Account API** (OAuth). Klient v1: `customerAccounts: false`. — <https://shopify.dev/docs/api/storefront/latest/mutations/customerAccessTokenCreate>, <https://shopify.dev/docs/api/usage/versioning>

## Niezweryfikowane (sprawdzić w teście live)
- Dokładny kształt `FilterValue.input` na drucie (string JSON vs obiekt) — klient obsługuje oba.
- Komunikat/`code` `userErrors` dla nieistniejącego koszyka w `cartLinesAdd` — klient rozpoznaje `field` zawierające `cartId` albo treść „cart … not exist/not found”.
- Czy root `products.filters` jest zawsze puste — klient i tak nie filtruje katalogu bez kolekcji.
