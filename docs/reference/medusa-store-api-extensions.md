# Medusa v2: kontrakt rozszerzeń Store API (backend `starters/medusa`)

Klient storefrontu (`packages/commerce-clients/medusa`) czyta dane spoza standardowego Store API Medusy 2.23.2
z metadanych i dwóch własnych tras. Odpowiednik dla Woo: `woocommerce-store-api-extensions.md`.
Zweryfikowane na żywym backendzie 2026-12-09.

**Jednostki:** wszystkie kwoty w kluczach `ecomm_*` i w trasach `/store/ecomm/*` to **liczby całkowite w
groszach** (jednostkach minor). Standardowe pola Medusy (`calculated_amount`, `unit_price`, `total`…) są w
jednostkach głównych (19.99) — klient przelicza je sam. Metadane edytowane w panelu admina mogą być stringami
cyfr (`"100"`); backend czyta tylko liczby całkowite / stringi cyfr, `"1.00"` jest ignorowane.

Wszystkie wywołania `/store/*` wymagają nagłówka `x-publishable-api-key` (klucz z `backend/.publishable-key`);
bez niego 400.

## Produkty i warianty

`GET /store/products?region_id=<id>` — `variants.metadata` jest w polach domyślnych.

| Pole | Typ | Znaczenie |
|---|---|---|
| `variant.metadata.ecomm_lowest_price_30d` | int (grosze) | Omnibus: najniższa cena efektywna w 30 dniach przed wejściem bieżącej ceny. Utrzymywana przez backend (subscriber + job godzinowy). Brak klucza = brak wcześniejszej ceny. Pokazywać tylko przy promocji (`original_amount > calculated_amount`, cennik `sale`). Podstawa jak ceny (brutto przy cenach z VAT). |
| `variant.metadata.ecomm_deposit` | int (grosze / szt.) | kaucja za opakowanie zwrotne; ustawiana ręcznie (panel / import) |

Przykład (seed demo): `DEMO-STOL` `calculated_amount 1990`, `original_amount 2490`,
`metadata {"ecomm_lowest_price_30d": 229000}`; `DEMO-SOK` `metadata {"ecomm_deposit": 100}`.

### `GET /store/ecomm/products/:id/price-history`

Szczegóły Omnibus (np. strona „historia ceny”). Produkt musi być opublikowany i w kanale sprzedaży klucza,
inaczej 404.

```json
{
  "product_id": "prod_…",
  "currency_code": "pln",
  "window_days": 30,
  "variants": [{
    "variant_id": "variant_…",
    "sku": "DEMO-STOL",
    "current_price": 199000,
    "current_since": "2026-12-09T15:56:52.905Z",
    "lowest_price_30d": 229000,
    "history": [
      { "amount": 249000, "from": "2026-11-19T15:56:52.832Z" },
      { "amount": 229000, "from": "2026-11-27T15:56:52.832Z" },
      { "amount": 249000, "from": "2026-12-03T15:56:52.832Z" },
      { "amount": 199000, "from": "2026-12-09T15:56:52.905Z" }
    ]
  }]
}
```

`history` = ceny obowiązujące w oknie 30 dni przed `current_since` + bieżąca; cena obowiązuje od `from` do
następnego wpisu. Brak historii → `current_price`/`lowest_price_30d` = `null`, `history: []`.

## Koszyk

| Pole | Znaczenie |
|---|---|
| linia z `metadata.ecomm_kind === "deposit"` | jedna linia „Kaucja za opakowania” na koszyk: `quantity 1`, `unit_price` = suma kaucji (jednostki główne), `is_tax_inclusive: true`, `is_discountable: false`, stawka `ecomm-deposit` 0%, bez `variant_id`/`product_id`. Wliczona w `item_total`, `total` i kwotę płatności; przechodzi na zamówienie. Nie pokazywać jako produktu. Backend przywraca ją po każdej zmianie koszyka (usunięcie/zmiana ilości przez klienta nic nie da). |

Promocje (np. `WITAJ10`, 10% zamówienia) nie obejmują kaucji.

Dane checkoutu zapisywane przez storefront w `POST /store/carts/:id { metadata }` przed złożeniem
zamówienia — Medusa kopiuje `cart.metadata` na zamówienie:

| Klucz | Typ | Uwagi |
|---|---|---|
| `ecomm_consents` | `{ terms: boolean, marketing: boolean }` | subscriber `order.placed` dopisuje `ecomm_consent_at` (ISO, czas złożenia zamówienia) |
| `ecomm_invoice` | `{ nip: string, company_name: string }` | NIP normalizowany do cyfr; inna długość niż 10 → ostrzeżenie w logu |
| `ecomm_pickup_point_id` | string | kod paczkomatu (np. `KRA01M`) |

## Wysyłka

`GET /store/shipping-options?cart_id=<id>&fields=+metadata` — **`metadata` nie jest w polach domyślnych**,
trzeba ją dopisać w `fields`.

| `shipping_option.metadata` | Typ | Znaczenie |
|---|---|---|
| `ecomm_method_type` | `"flat_rate"` / `"local_pickup"` | typ z `config/shipping.json` |
| `ecomm_requires_pickup_point` | `true` | wymaga wyboru paczkomatu |
| `ecomm_pickup_point_provider` | `"inpost"` | dostawca punktów dla trasy poniżej |
| `ecomm_eta_days` | `"1-2"` | czas dostawy w dniach |
| `ecomm_free_shipping_from` | int (grosze) | próg darmowej dostawy tej opcji |

`region.metadata.ecomm_free_shipping_threshold` (int, grosze) — najniższy próg darmowej dostawy w regionie
(do banerów „darmowa dostawa od…”). Sama darmowa dostawa jest ceną opcji: `amount` = 0, gdy `item_total`
koszyka ≥ próg (reguła ceny Medusy), więc `amount` z listy opcji jest już właściwą kwotą.

### `GET /store/ecomm/pickup-points?shipping_option_id=<id>&q=<tekst>`

`q`: kod paczkomatu (`KRA01M`), kod pocztowy (`30-001`, najbliższe w 10 km) albo miasto.

```json
{ "pickup_points": [
  { "id": "KRA01M", "name": "Paczkomat KRA01M", "street": "Wadowicka 4", "postcode": "30-415",
    "city": "Kraków", "description": "Na tyłach stacji", "open_247": true }
] }
```

- brak `shipping_option_id` → 400; nieznana opcja → 404;
- opcja bez `ecomm_requires_pickup_point` / innego dostawcy niż `inpost` → `{ "pickup_points": [] }`;
- puste `q` → `[]`; API InPost niedostępne → 502; maks. 25 punktów; wyniki w cache 1 h.
- Backend pyta publiczne API punktów ShipX (`https://api-shipx-pl.easypack24.net/v1/points`, bez tokenu);
  opcjonalnie `INPOST_API_TOKEN`, `INPOST_SANDBOX=1`, `INPOST_POINTS_API` (atrapa lokalna) w `backend/.env`.

## Zmiana kontraktu

Zmiana kształtu któregokolwiek pola = zmiana w `packages/commerce-clients/medusa/src/mapping.ts` + fixture'y
testów kontraktowych klienta + ten dokument + `starters/medusa/backend/src/lib/*`.
