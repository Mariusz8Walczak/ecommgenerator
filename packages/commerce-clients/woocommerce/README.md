# @ecomm/commerce-client-woocommerce

`WooCommerceClient implements CommerceClient` (PRD-006 FR-006-06, PRD-011). Storefront React rozmawia z WooCommerce wyłącznie przez **Store API v1** (`/wp-json/wc/store/v1`) i WP REST (`/wp-json/wp/v2`) dla treści. Bez ciasteczek i nonce: koszyk identyfikuje nagłówek `Cart-Token`.

```ts
import { WooCommerceClient } from "@ecomm/commerce-client-woocommerce";

const client = new WooCommerceClient({
  baseUrl: "https://sklep.example.pl",      // adres WordPressa, bez /wp-json
  locale: "pl-PL",
  // fetch: cachedFetch,                     // opcjonalnie: wstrzyknięty fetch (SSR, testy)
  extensions: {
    namespace: "ecomm",                      // przestrzeń w `extensions` (mu-plugin ecomm-headless)
    attributeDisplay: { kolor: "swatch", rozmiar: "button" },
    brandAttribute: "marka",
    pickupPointMethodIds: ["easypack_parcel_machines"],
  },
});
```

## Mapowanie

| CommerceClient | Store API | Uwagi |
|---|---|---|
| `listCategories`, `getCategory` | `GET /products/categories?per_page=100` | Brak filtra po slugu w Store API — filtrujemy listę. `parent: 0` → brak `parentId`. |
| `listProducts` | `GET /products?category=&search=&attributes[i][attribute\|slug\|operator]=&stock_status[0]=instock&orderby=&order=&per_page=&page=` | `total` z `X-WP-Total`. Strona za ostatnią (400 `rest_post_invalid_page_number`) → pusta strona. Sort: featured→`menu_order`, price→`price`, newest→`date desc`, name→`title`. |
| `getProductsByIds` | `GET /products?include=…&orderby=include` | Kolejność z wejścia, nieznane id pomijane. |
| `getProduct` | `GET /products?slug=…` + `GET /products?type=variation&parent=<id>` + `GET /products?related=<id>` | Opcje = atrybuty `has_variations`; wartości wariantu z `variations[].attributes` rodzica (nazwa = etykieta atrybutu, wartość = slug termu); ceny i stan z obiektów wariantów. |
| `getFacets` | `GET /products/attributes`, `GET /products/attributes/<id>/terms`, `GET /products/collection-data?calculate_attribute_counts[i][taxonomy]=pa_x&…[query_type]=or&calculate_stock_status_counts=true` | Kod facetu = taksonomia bez `pa_`. Kolor swatcha z opisu termu (`#rrggbb`). Facet `dostepnosc` jak w mock clientcie. |
| `getCart` / `addToCart` / `updateLine` / `removeLine` | `GET /cart`, `POST /cart/add-item {id, quantity}`, `/cart/update-item {key, quantity}`, `/cart/remove-item {key}` | `Cart.id` = `Cart-Token` z nagłówka odpowiedzi; `CartLine.id` = `items[].key`. 409 z `data.cart` → zwracamy świeży koszyk. Nieznany token → nowy pusty koszyk. |
| `applyCoupon` | `POST /cart/apply-coupon {code}` | 400 `woocommerce_rest_cart_coupon_error` → koszyk bez zmian (jak mock). |
| `getShippingMethods` / `setShipping` | `cart.shipping_rates[].shipping_rates[]`, `POST /cart/select-shipping-rate {package_id, rate_id}`, `POST /cart/extensions {namespace:"ecomm", data:{pickup_point_id}}` | Cena = `price + taxes`. |
| `getPaymentMethods` | `cart.payment_methods` (lista id bramek) | Etykiety/rodzaj: `bacs`/`cheque` → offline, `cod` → on-delivery, `ecomm_p24` → „Przelewy24”, `ecomm_payu` → „PayU”, redirect; reszta → redirect; nadpisanie przez `extensions.ecomm.payment_methods`. |
| `searchPickupPoints` | `GET /wp-json/ecomm/v1/pickup-points?method=<rate_id>&q=<tekst>` (mu-plugin `ecomm-inpost.php`) | 400/404 (metoda bez punktów, sklep bez modułu) → `[]`; pusty tekst → `[]` bez zapytania. |
| `startCheckout` | `POST /cart/update-customer`, `select-shipping-rate`, `POST /checkout` | `payment_result.redirect_url` do bramki → `{kind:"redirect"}`; strona `order-received` WordPressa → `{kind:"next-step", step:"confirmation", orderId}`. W `extensions.ecomm` wysyłamy `consents`, `pickup_point_id`, `invoice {nip, company_name}`. |
| `getPage`, `listPosts` | `GET /wp/v2/pages?slug=`, `GET /wp/v2/posts?per_page=&_embed=wp:featuredmedia` | HTML → tekst z akapitami rozdzielonymi pustą linią (szablony renderują tekst). |

### Kwoty
Store API zwraca kwoty jako string w jednostkach `currency_minor_unit`. `Money` w storefront-kit to grosze (2 miejsca) — waluty z inną liczbą miejsc są przeskalowane. Ceny produktów są w trybie `woocommerce_tax_display_shop` (sklepy PL: brutto). Kwoty koszyka pokazujemy brutto: `subtotal = total_items + total_items_tax`, `discount = total_discount + total_discount_tax`, `shipping = total_shipping + total_shipping_tax`, `total = total_price` (autorytatywne), `deposits = extensions.ecomm.deposits_total`. Kaucje są w Woo opłatą (fee) wliczoną w `total_price` — nie dodajemy ich drugi raz. Tożsamość `total = subtotal − discount + shipping + deposits` zachodzi, dopóki sklep nie ma innych opłat (fee) niż kaucja.

### Obrazy
Store API nie podaje wymiarów. Szerokość bierzemy z wpisu `srcset` odpowiadającego `src`, wysokość przy założeniu proporcji `defaultImageSize` (1:1). Do poprawienia, gdy mu-plugin wystawi wymiary.

## Kontrakt `extensions.ecomm` (mu-plugin `ecomm-headless`)

Dane, których Store API nie ma, dostarcza nasz mu-plugin (`starters/woocommerce/mu-plugins/ecomm-headless.php`) przez `woocommerce_store_api_register_endpoint_data` w przestrzeni `ecomm`. Kwoty: string w jednostkach `currency_minor_unit`, jak ceny Store API.

**Dostarczane dziś (zweryfikowane na WooCommerce 11.3.1):**

| Endpoint | Pole | Typ | Znaczenie |
|---|---|---|---|
| product, variation | `lowest_price_30d` | `string \| null` | Omnibus: najniższa cena z 30 dni przed obniżką; tylko gdy produkt jest w promocji. → `Variant.lowestPrice30d`, `ProductSummary.lowestPrice30d` |
| product, variation | `deposit` | `string \| null` | Kaucja za sztukę. → `Variant.deposit` |
| cart | `deposits_total` | `string` | Suma kaucji brutto; ta sama kwota jest opłatą „Kaucja za opakowania” (`fees[].key = "kaucja-za-opakowania"`) w `total_price`. → `Cart.deposits` |

**Odczytywane, jeśli są (propozycja rozszerzenia mu-pluginu, dziś brak):**

| Endpoint | Pole | Typ | Zastosowanie |
|---|---|---|---|
| product, variation | `unit_price` | `{price: string, unit: string} \| null` | Cena jednostkowa (PL/UE, towary na wagę/objętość) |
| product, variation | `lead_time_days` | `number \| null` | Czas realizacji (meble na zamówienie) |
| product | `badges` | `string[]` | `new`, `bestseller`, `made-to-order`, `seasonal`, `chilled` (`sale` liczymy z `on_sale`) |
| product | `specs` | `{label, value}[]` | Tabela specyfikacji |
| product | `subtitle` | `string \| null` | Podtytuł karty (inaczej: marka z `brands` lub atrybutu `marka`) |
| product | `swatches` | `{[taxonomy]: {[termSlug]: cssColor}}` | Kolory swatchy na karcie i w opcjach |
| cart item | `product_id`, `product_slug` | `number`, `string` | Id/slug rodzica dla wariantów (dziś `CartLine.productId` = id wariantu, slug z `permalink`) |
| cart | `free_shipping_threshold` | `string \| null` | Próg darmowej dostawy → `Cart.freeShippingThreshold` |
| cart | `shipping_rates` | `{[rate_id]: {requires_pickup_point?, eta_days?}}` | Paczkomaty i czas dostawy (bez tego: `pickupPointMethodIds` z opcji klienta) |
| cart | `payment_methods` | `{[id]: {label?, kind?}}` | Etykiety bramek (Store API zwraca tylko id) |
| cart | `pickup_point_id` | `string \| null` | Wybrany paczkomat (echo) |

**Zapisy, które mu-plugin powinien obsłużyć:**
- `POST /cart/extensions` z `{namespace: "ecomm", data: {pickup_point_id}}` — callback `woocommerce_store_api_register_update_callback` zapisuje paczkomat w sesji. Gdy go brak, klient ignoruje błąd, a paczkomat i tak idzie w `POST /checkout`.
- `POST /checkout` z `extensions.ecomm = {consents: {terms, marketing}, pickup_point_id?, invoice?: {nip, company_name}}` — zarejestrowany schemat dla endpointu checkout i zapis do meta zamówienia (paczkomat dla InPost, NIP dla faktury, zgody). Bez schematu Woo 11.3.1 wycina tę przestrzeń nazw z żądania — schemat rejestruje `ecomm-headless.php` (od generatora 0.4.0).

## Konta klientów (luka)
Store API nie ma logowania, rejestracji ani listy zamówień. `capabilities.customerAccounts = true`, ale:
- `login()` → `null` (TODO: endpoint tokenu — wtyczka JWT albo trasa mu-pluginu wydająca Application Password),
- `register()` → rzuca `WooCommerceApiError` 501 (TODO; dziś konto można założyć tylko w checkoucie: `create_account` + `customer_password`),
- `getCustomer()` → `GET /wp/v2/users/me?context=edit` z nagłówkami z opcji `authHeaders` (Application Password / JWT); bez nich lub przy błędzie → `null`,
- `listOrders()` → `[]` (TODO: `/wc/v3/orders` wymaga uprawnień managera; potrzebna uwierzytelniona trasa mu-pluginu „moje zamówienia”).
Odczyty konta nigdy nie rzucają wyjątku.

## Ograniczenia
- Warianty z atrybutem „Dowolny” (Any) nie są obsługiwane — `add-item` wysyła tylko id wariantu. Provisioning tworzy warianty z jawnymi wartościami.
- Facety liczone jednym zapytaniem `collection-data` (`query_type=or`).
- Cache atrybutów żyje tyle, co instancja klienta.

## Testy
- `src/woocommerce-client.contract.test.ts` — wspólny kontrakt `@ecomm/storefront-kit/contract` + testy specyficzne dla Woo na fałszywym Store API (`test/fake-store-api.ts`, deterministyczne, bez sieci; kształty zgodne z dokumentacją i z żywym WooCommerce 11.3.1).
- `src/mapping.test.ts` — mapowanie cen, atrybutów, koszyka (próbka nagrana z WooCommerce 11.3.1).
- `src/woocommerce-client.live.test.ts` — kontrakt na żywym sklepie, tylko gdy ustawiono `WOO_STORE_API_URL` (np. `WOO_STORE_API_URL=http://localhost:8088 npx vitest run packages/commerce-clients/woocommerce`). Uwaga: składa prawdziwe zamówienie (bacs, on-hold).

Źródła: `woocommerce/woocommerce` trunk — `docs/apis/store-api/resources-endpoints/*.md`, `docs/apis/store-api/cart-tokens.md`, `docs/apis/store-api/extending-store-api/*.md`, `plugins/woocommerce/src/StoreApi/Schemas/V1/ProductSchema.php`, `ProductCollectionDataSchema.php`, `Routes/V1/Products.php`.
