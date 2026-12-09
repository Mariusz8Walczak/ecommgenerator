# @ecomm/commerce-client-medusa

`MedusaCommerceClient implements CommerceClient` (PRD-008 FR-008-04, PRD-011). Storefront React rozmawia z Medusą v2 wyłącznie przez **Store API** (`/store/*`) i trasy logowania klienta (`/auth/customer/emailpass`). Każde żądanie niesie nagłówek `x-publishable-api-key` (klucz z provisioningu, wyznacza kanał sprzedaży). Koszyk identyfikuje id koszyka Medusy (`Cart.id` = `cart.id`), bez ciasteczek.

```ts
import { MedusaCommerceClient } from "@ecomm/commerce-client-medusa";

const client = new MedusaCommerceClient({
  baseUrl: "http://localhost:9000",          // backend Medusy, bez /store
  publishableKey: process.env.MEDUSA_PUBLISHABLE_KEY!,
  countryCode: "pl",                          // region = ten, który zawiera kraj; ceny brutto dla tego kraju
  // regionId: "reg_...",                     // opcjonalnie: wymuszony region
  locale: "pl-PL",
  // fetch: cachedFetch,                      // opcjonalnie: wstrzyknięty fetch (SSR, testy)
  extensions: {
    optionDisplay: { kolor: "swatch", rozmiar: "button" },
    pickupPointProviderIds: [],               // provider_id opcji wysyłki z paczkomatem, gdy metadata milczy
    paymentMethods: { pp_system_default: { label: "Przelew tradycyjny", kind: "offline" } },
  },
  authToken: () => session.get("medusaToken"),           // JWT klienta z sesji storefrontu (SSR)
  onAuthToken: (token) => session.set("medusaToken", token),
  // capabilities: { b2bPrices: true },       // gdy sklep ma price lists dla grup klientów
});
```

Klient jest singletonem po stronie serwera (`commerce.server.ts`), więc **nie trzyma tokenu klienta w sobie**: `login()`/`register()` oddają JWT przez `onAuthToken`, a odczyty konta biorą go z `authToken()`. Do SSR jest też `loginWithToken(email, password)` → `{ customer, token } | null`.

## Weryfikacja API (źródła)

- Kwoty w v2 są w **jednostkach głównych** (`19.9` = 19,90 zł): „In Medusa v1, prices were stored in the smallest currency unit. In Medusa v2, prices are stored in the major unit” — <https://docs.medusajs.com/learn/introduction/from-v1-to-v2>; przykład `formatPrice` przekazuje `calculated_amount` wprost do `Intl.NumberFormat` — <https://docs.medusajs.com/resources/storefront-development/products/price/examples/show-price>. JSON niesie je jako liczby (BigNumber). Kody walut są małymi literami (`pln`).
- Ceny wariantów: `fields=*variants.calculated_price,...` (musi być na początku) + `region_id`; `calculated_amount_with_tax` / `original_amount_with_tax` tylko gdy podano **też** `country_code` — <https://docs.medusajs.com/resources/storefront-development/products/price>.
- `fields`: `+`/`-` dodają/usuwają z domyślnych, `*relacja` = wszystkie pola relacji, niedozwolone pola są po cichu pomijane; `limit`/`offset`/`order` (`-` = malejąco, tylko dozwolone pola) — <https://docs.medusajs.com/api/store>.
- Trasy i ciała żądań: `packages/core/js-sdk/src/store/index.ts`; domyślne i dozwolone pola: `packages/medusa/src/api/store/*/query-config.ts`; walidatory: `packages/medusa/src/api/store/*/validators.ts` (repo `medusajs/medusa`, gałąź develop; backend startera: 2.23.2).

## Mapowanie

| CommerceClient | Store API | Uwagi |
|---|---|---|
| (region) | `GET /store/regions?limit=100` albo `GET /store/regions/{regionId}` | Region zawierający `countryCode`, inaczej pierwszy. Cache `cacheTtlMs` (domyślnie 5 min). |
| `listCategories`, `getCategory` | `GET /store/product-categories?fields=id,name,handle,description,rank,parent_category_id,metadata&limit=100&offset=` | `slug` = `handle`. `productCount` z jednego skanu `GET /store/products?fields=id,*categories` (bezpośrednia przynależność, cache jak region). Obraz kategorii z `metadata.ecomm_image`. Rodzic spoza drzewa kanału → brak `parentId`. |
| `listProducts` | `GET /store/products?fields=…&region_id=&country_code=&category_id[]=&q=&order=&limit=&offset=` | Kategoria obejmuje podkategorie. Sort: featured → domyślny, newest → `-created_at`, name → `title`. **Sort po cenie i filtry** (opcje, `kategoria`, `cena`, `dostepnosc`, atrybuty `kolekcja`/`typ`/`material`) liczone lokalnie na skanie pasujących produktów (do `maxScan`, domyślnie 1000) — Store API nie sortuje po `calculated_price` i nie filtruje po wartościach opcji. |
| `getProductsByIds` | `GET /store/products?id[]=…&fields=…` | Kolejność z wejścia, nieznane id pomijane. |
| `getProduct` | `GET /store/products?handle=…&fields=…,description` + `GET /store/products?category_id[]=<pierwsza>&fields=id&limit=9` | Medusa nie ma „powiązanych”: inne produkty z pierwszej kategorii (max 8). Opcja „Default option” (produkt bez wariantów) jest ukrywana. Kod opcji = slug tytułu (`Drewno` → `drewno`), wartość = slug wartości. |
| `getFacets` | skan jak wyżej | Brak endpointu facetów: opcje (licznik = produkty z wartością, pozostałe filtry zastosowane), `kategoria` (tylko bez wybranej kategorii), `cena` (`price-range`, do 5 przedziałów `od-do` w groszach, półotwarte), `dostepnosc` (jak mock/Woo). |
| `getCart` | `GET /store/carts/{id}`; bez id: `POST /store/carts {region_id, shipping_address:{country_code}}` | Nieznany (404) albo złożony (`completed_at`) koszyk → pusty, **niezapisany** koszyk z `id: ""` (stare ciasteczko nie tworzy koszyka przy każdym widoku). |
| `addToCart` | `POST /store/carts/{id}/line-items {variant_id, quantity}`; bez koszyka: `POST /store/carts {…, items}` | Ten sam wariant scala się w jedną linię (Medusa). 404/zamknięty koszyk → nowy koszyk; inne błędy (stan magazynu) są rzucane. Nowy koszyk dostaje kraj rynku jako `shipping_address.country_code` — bez tego opcje wysyłki i podatki nie mają kontekstu. |
| `updateLine`, `removeLine` | `POST /store/carts/{id}/line-items/{lineId} {quantity}`, `DELETE …` (→ `{id, deleted, parent: cart}`) | `quantity` ≥ 1 (jak Woo). |
| `applyCoupon` | `POST /store/carts/{id}/promotions {promo_codes:[code]}` | Kody w Medusie rozróżniają wielkość liter, nieznany kod → 400 `invalid_data` (zweryfikowane na 2.23.2): próbujemy kod jak wpisany, potem wielkimi literami; dalej 4xx → koszyk bez zmian. `couponCodes` = `promotions` z kodem, bez automatycznych. |
| `getShippingMethods` | `GET /store/shipping-options?cart_id=&fields=+metadata` (`metadata` nie jest w polach domyślnych tej trasy); dla `price_type: "calculated"`: `POST /store/shipping-options/{id}/calculate {cart_id}` | Cena = `amount` (brutto przy cenach z podatkiem). Opcja kalkulowana, której nie da się wycenić, nie jest pokazywana. |
| `setShipping` | `POST /store/carts/{id}/shipping-methods {option_id, data?: {pickup_point_id}}` | `data` trafia do providera fulfillmentu (`validateFulfillmentData`) i zostaje na metodzie wysyłki zamówienia. |
| `searchPickupPoints` | `GET /store/ecomm/pickup-points?shipping_option_id=&q=` (rozszerzenie backendu) | Pusty tekst → `[]` bez zapytania; 400/404 (brak modułu, nieznana opcja) → `[]`; max 25. |
| `getPaymentMethods` | `GET /store/payment-providers?region_id=` | Etykiety: `pp_system_default` → „Przelew tradycyjny” (offline), `*p24*`/`przelewy24` → Przelewy24, `payu` → PayU, `stripe` → „Karta płatnicza” (redirect), `cod` → przy odbiorze; reszta → id, redirect. Nadpisanie: `extensions.paymentMethods`. |
| `startCheckout` | `POST /store/carts/{id} {email, shipping_address, billing_address, metadata}` → `GET /store/shipping-options` → `POST …/shipping-methods` → `POST /store/payment-collections {cart_id}` (gdy brak) → `POST /store/payment-collections/{id}/payment-sessions {provider_id}` → `session.data.redirect_url` ? redirect : `POST /store/carts/{id}/complete` | `complete` → `{type:"order", order}` = `{kind:"next-step", step:"confirmation", orderId: order.id}`; `{type:"cart", error}` → `MedusaApiError` 402. Brak zgody na regulamin, nieznana opcja wysyłki albo paczkomat bez punktu → wyjątek **przed** złożeniem zamówienia. |
| `login`, `register` | `POST /auth/customer/emailpass {email,password}` → `{token}`; `POST /auth/customer/emailpass/register` → token rejestracyjny → `POST /store/customers {email, first_name, last_name}` (Bearer) → ponowne logowanie | Złe hasło → `null`. Istniejąca tożsamość → `MedusaApiError`. |
| `getCustomer`, `listOrders` | `GET /store/customers/me`, `GET /store/orders?fields=id,display_id,status,total,currency_code,created_at&order=-created_at` (Bearer) | Bez tokenu / przy błędzie: `null` / `[]` — nigdy wyjątek. `number` = `display_id`. |
| `getPage`, `listPosts` | — | Medusa nie ma CMS: `null` / `[]` (patrz „Luki”). |

### Kwoty
`decimalToMinor` przesuwa przecinek na **zapisie dziesiętnym** liczby (`String(19.9)` = `"19.9"` → 1990), zaokrąglając połówki od zera na trzecim miejscu (`1.005` → 101) — żadnego `x * 100` na floatach (`19.9 * 100 = 1989.9999…`). `Money` storefront-kitu ma zawsze 2 miejsca, waluta wielkimi literami.

Ceny produktów: `calculated_amount_with_tax` (gdy jest, czyli przy `region_id` + `country_code`), inaczej `calculated_amount`; `compareAtPrice` = `original_amount(_with_tax)`, gdy wyższa (cennik typu `sale`). Koszyk brutto:
- linia: `unit_price` (gdy `is_tax_inclusive: false` → doliczamy sumę `tax_lines[].rate`, jedno zaokrąglenie), `total = unit × quantity`;
- `deposits` = linie z `metadata.ecomm_kind === "deposit"` (nie są pokazywane jako linie);
- `shipping` = `original_shipping_total` (brutto przed rabatem na wysyłkę), tylko gdy wybrano metodę;
- `total` = `cart.total` Medusy (autorytatywne); `discount` = różnica, która domyka `total = subtotal − discount + shipping + deposits` (rabaty na produkty i na wysyłkę lądują w `discount`). Bez promocji `discount = 0`, a `total` to zwykła suma (pochłania grosze zaokrągleń w regionach z cenami netto).

## Kontrakt rozszerzeń (backend `starters/medusa`)

Źródło prawdy po stronie backendu: `docs/reference/medusa-store-api-extensions.md`.

Dane spoza standardowego Store API. Kwoty w metadanych: **liczby całkowite w groszach** (liczba albo string cyfr — panel admina zapisuje stringi). JSON w stringu (np. `"{\"kolor\":…}"`) jest parsowany.

**Zgodne z tym, co dziś zapisuje backend startera** (`src/lib/deposit.ts`, `price-recorder.ts`, `store-config.ts`):

| Gdzie | Klucz | Typ | → |
|---|---|---|---|
| `variant.metadata` | `ecomm_lowest_price_30d` | grosze | `Variant.lowestPrice30d` / `ProductSummary.lowestPrice30d` — pokazywane tylko, gdy wariant jest w promocji (`compareAtPrice`) |
| `variant.metadata` | `ecomm_deposit` | grosze / szt. | `Variant.deposit` |
| linia koszyka | `metadata.ecomm_kind === "deposit"` | — | suma → `Cart.deposits` (backend trzyma jedną linię „Kaucja za opakowania”, qty 1, VAT 0%) |
| `shipping_option.metadata` | `ecomm_requires_pickup_point` | `true` / `"true"` | `ShippingMethod.requiresPickupPoint` (czytamy też `requires_pickup_point`; awaryjnie `pickupPointProviderIds`) |
| `shipping_option.metadata` | `ecomm_eta_days` | `"1-2"` albo `[1, 2]` | `ShippingMethod.etaDays` |
| `shipping_option.metadata` | `ecomm_free_shipping_from` | grosze | `Cart.freeShippingThreshold` (najniższy z opcji koszyka; jedno zapytanie na czas życia cache). Pierwszeństwo ma `region.metadata.ecomm_free_shipping_threshold`. |

**Odczytywane, jeśli są (propozycja; backend dziś ich nie zapisuje):**

| Gdzie | Klucz | Typ | → |
|---|---|---|---|
| `variant.metadata` | `ecomm_unit_price` | `{price: grosze, unit: "1 kg"}` | `Variant.unitPrice` |
| `variant.metadata` | `ecomm_lead_time_days` | liczba | `Variant.leadTimeDays` |
| `product.metadata` | `ecomm_badges` | `string[]` albo `"new,bestseller"` | odznaki (`sale` liczymy z cen) |
| `product.metadata` | `ecomm_specs` | `{label, value}[]` | `Product.specs` |
| `product.metadata` | `ecomm_swatches` | `{[kodOpcji]: {[slugWartości]: cssColor}}` | kolory swatchy (opcje i facety) |
| `product.metadata` | `ecomm_summary`, `ecomm_subtitle` | string | `Product.summary` (inaczej `subtitle`), podtytuł karty (inaczej `subtitle` / kolekcja) |
| `product_category.metadata` | `ecomm_image` | URL | `Category.image` |
| `image.metadata` | `width`, `height`, `alt` | liczby / string | wymiary obrazu (inaczej 1200×1200) |

**Trasy i zapisy, które backend powinien obsłużyć:**
- `GET /store/ecomm/pickup-points?shipping_option_id=<id>&q=<tekst>` (z `x-publishable-api-key`) → `{ pickup_points: [{ id, name, street, postcode, city, description?, open_247 }] }` (przyjmujemy też gołą tablicę). Opcja bez paczkomatów → `[]`, nieznana opcja → 404. Backend proxy'uje API przewoźnika (`ecomm_pickup_point_provider`, np. `inpost`). Istnieje w starterze (publiczne API punktów ShipX, cache 1 h).
- Metoda wysyłki: `data.pickup_point_id` — provider fulfillmentu paczkomatów powinien w `validateFulfillmentData` odrzucić brak punktu.
- Koszyk przed złożeniem: `metadata.ecomm_consents {terms, marketing}`, `metadata.ecomm_invoice {nip, company_name}`, `metadata.ecomm_pickup_point_id` — do przeniesienia na zamówienie (subscriber `order.placed`).
- Płatność z przekierowaniem (P24/PayU): provider wkłada adres bramki do `payment_session.data.redirect_url` (akceptujemy też `redirectUrl`/`url`). Zamówienie tworzy webhook providera (Medusa `processPaymentWorkflow` kończy koszyk po autoryzacji) — storefront nie woła `complete`. Opcja `paymentReturnUrl` klienta wysyła `data.return_url` + `cart_id` przy tworzeniu sesji.

## Capabilities
`coupons: true`, `customerAccounts: true`, `checkout: "headless"`; `wishlist`, `compare`, `reviews`: `false` (brak w Medusie bez własnych modułów); `b2bPrices: false` domyślnie — ceny z price lists grup klientów działają same, gdy `authToken` zwraca token zalogowanego klienta (żądania katalogu idą z `Authorization`), więc sklep B2B ustawia `capabilities: { b2bPrices: true }`.

## Luki
- **Treści**: Medusa nie ma stron ani bloga → `getPage()` `null`, `listPosts()` `[]`. Strony prawne trzeba serwować z plików storefrontu albo dodać moduł CMS (decyzja dla PRD-008).
- **Facety, sort po cenie, filtry opcji** liczone na skanie do `maxScan` produktów (kilka zapytań po 100) — dobre dla katalogów do ~1000 produktów; większe sklepy potrzebują indeksu (moduł Index Medusy / wyszukiwarka).
- **Liczniki kategorii** to bezpośrednia przynależność (bez podkategorii), z jednego skanu katalogu na czas życia cache.
- **Opcje wysyłki kalkulowane** wyceniane osobnym zapytaniem na opcję.
- Obrazy bez wymiarów (Medusa ich nie zna) — 1200×1200, chyba że `image.metadata.width/height`.
- `startCheckout` dla płatności z przekierowaniem zostawia koszyk otwarty do czasu webhooka — strona powrotu storefrontu powinna pokazać status (do zrobienia razem z providerem P24/PayU).

## Weryfikacja na żywym backendzie (2026-12-09, Medusa 2.23.2, seed demo)
Kontrakt `CommerceClient` 14/14 zielony. Potwierdzone: `order=title` i `order=-created_at` są dozwolone; `*categories`, `*collection`, `*type` w `fields` działają; drugi `POST …/shipping-methods` zastępuje poprzednią metodę; nieznany kod promocji → 400; linia kaucji (qty 1, VAT 0%) wliczona w `total`; darmowa wysyłka jako `amount: 0` opcji powyżej progu.

## Testy
- `src/medusa-client.contract.test.ts` — wspólny kontrakt `@ecomm/storefront-kit/contract` + testy specyficzne dla Medusy na fałszywym Store API (`test/fake-store-api.ts`: kształty z query-config/SDK Medusy, kwoty dziesiętne w jednostkach głównych, metadane jak zapisuje backend startera; deterministyczne, bez sieci).
- `src/mapping.test.ts` — przeliczanie kwot bez dryfu, brutto z netto, metadane, koszyk z kaucją i rabatem.
- `src/medusa-client.live.test.ts` — kontrakt na żywym backendzie, tylko gdy ustawiono `MEDUSA_STORE_API_URL` i `MEDUSA_PUBLISHABLE_KEY` (np. `MEDUSA_STORE_API_URL=http://localhost:9000 MEDUSA_PUBLISHABLE_KEY=pk_… npx vitest run packages/commerce-clients/medusa`). Produkt/kategorię/wariant wybiera z katalogu (albo `MEDUSA_PRODUCT_SLUG`, `MEDUSA_CATEGORY_SLUG`, `MEDUSA_VARIANT_ID`, `MEDUSA_COUPON`). Uwaga: składa prawdziwe zamówienia (provider ręczny).
