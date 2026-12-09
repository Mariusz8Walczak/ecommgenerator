# starters/medusa — backend Medusa v2 (PRD-008)

Headless backend Medusa v2 (Store API + panel admina) dla sklepu z naszym storefrontem React
(`packages/commerce-clients/medusa`). Storefront Next.js Medusy **nie** jest używany.

## Wersje (przypięte dokładnie, zweryfikowane 2026-12-09)

| Pakiet | Wersja | Źródło |
|---|---|---|
| `@medusajs/medusa`, `framework`, `cli`, `admin-sdk`, `admin-shared`, `caching`, `dashboard`, `draft-order` | **2.23.2** (npm `latest`, 2026-12-03) | https://registry.npmjs.org/@medusajs/medusa |
| zestaw zależności backendu | jak w oficjalnym szablonie | `create-medusa-app@2.23.2` klonuje `github.com/medusajs/dtc-starter` (gałąź `main`, commit „update @medusajs/* to v2.23.2”), plik `apps/backend/package.json`; wersje „^” z jego `pnpm-lock.yaml` przypięte dokładnie |
| `@medusajs/ui` | **4.3.2** | szablon ma 4.3.0, ale `@medusajs/draft-order` i `@medusajs/cloud` 2.23.2 wymagają peer `4.3.2` — bierzemy 4.3.2, bez ostrzeżeń peer |
| Node | **>= 22.23.4** (`.nvmrc`: 22.24.0) | `engines` szablonu dtc-starter (`@medusajs/medusa` 2.23.2 sam wymaga `>=22.22.0`) |
| pnpm | 9.15.4 (`packageManager`) | jak fabryka; lockfile v9 |
| Postgres | `postgres:17.12-alpine3.24` | Docker Hub |
| Redis | `redis:7.4.12-alpine` | Docker Hub |

Pominięte względem szablonu: jest/`@swc/jest`/`@medusajs/test-utils` (testy czystej logiki są w `test/` i
chodzą w `npx vitest run` fabryki), `migration-scripts/initial-data-seed.ts` (dtc-starter seeduje demo przy
`db:migrate`; u nas dane tworzy wyłącznie `provision` z konfiguracji).

Uwaga: oficjalne `medusa-starter-default` (gałąź `master`) stoi na 2.18.0 — create-medusa-app od 2.2x używa
`dtc-starter`, więc to on jest wzorcem.

## Układ

| Plik | Właściciel | Opis |
|---|---|---|
| `docker-compose.yml`, `.env.example` | generator | Postgres (host `5442`) i Redis (host `6389`) |
| `config/store.json` | generator | waluta, kraje, VAT (klasy → typy produktów), płatności, kanał sprzedaży, magazyn — ten sam kształt co w starterze WooCommerce |
| `config/shipping.json` | zespół sklepu | strefy, metody, koszty, darmowa dostawa od kwoty |
| `backend/` | generator | aplikacja Medusa (własny root pnpm: `pnpm-workspace.yaml` + `pnpm-lock.yaml`) |
| `backend/src/scripts/provision.ts` | generator | idempotentny provisioning z `config/*.json` |
| `backend/src/scripts/seed-demo.ts` | generator | opcjonalne dane demo (lustro `seed-demo.php` z Woo) |
| `backend/src/modules/ecomm-price-history` | generator | moduł Omnibus: tabela `ecomm_price_snapshot` + migracja |
| `backend/src/subscribers`, `jobs`, `workflows/hooks`, `api/store/ecomm` | generator | Omnibus, kaucja, zamówienie, paczkomaty |
| `test/*.test.ts` | fabryka | testy czystej logiki (`src/lib`), uruchamiane przez `npx vitest run` w fabryce |

Kontrakt dla storefrontu: `docs/reference/medusa-store-api-extensions.md`.

## Start (lokalnie, Windows + Git Bash albo Linux/macOS)

```bash
cp .env.example .env                       # wpisz POSTGRES_PASSWORD (losowe)
cd backend && cp .env.example .env         # DATABASE_URL z tym samym hasłem, JWT_SECRET / COOKIE_SECRET / AUTH_MFA_ENCRYPTION_KEY:
                                           #   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
cd .. && docker compose up -d --wait       # Postgres + Redis
cd backend
pnpm install --frozen-lockfile             # Node >= 22.23.4
pnpm db:migrate                            # migracje Medusy + modułu ecommPriceHistory
pnpm provision                             # idempotentny; drugi przebieg: "created 0, updated 0"
pnpm seed:demo                             # opcjonalnie: produkty demo, promocja WITAJ10
npx medusa user -e admin@example.com -p '<hasło>'   # konto panelu (hasło tylko w menedżerze haseł / .env)
pnpm dev                                   # http://localhost:9000
```

- Store API: `http://localhost:9000/store/*` z nagłówkiem `x-publishable-api-key: <backend/.publishable-key>`.
- Panel admina: `http://localhost:9000/app`.
- Klucz publiczny (publishable) zapisuje `provision` do `backend/.publishable-key` (gitignored); storefront
  przepisuje go do swojego `.env` (`MEDUSA_PUBLISHABLE_KEY`). To nie jest sekret — trafia do przeglądarki.

Zmierzone na Windows 11 (Docker Desktop, cache pnpm ciepły, 2026-12-09): `compose up --wait` 15 s,
`pnpm install --frozen-lockfile` 52 s, `db:migrate` ~2 min (pierwszy raz), `provision` 11 s, `seed:demo` 12 s,
`pnpm dev` do `/health` 40 s — razem ok. 4,5 min od `compose up` do działającego Store API.

## Provisioning (`pnpm provision`)

Kolejność: typy produktów (klasy VAT + „Kaucja (poza VAT)”) → region → regiony podatkowe i stawki → kanał
sprzedaży → magazyn (+ provider `manual_manual`, + kanał) → profil wysyłki → zestawy fulfillmentu
„dostawa” i „odbiór osobisty” → strefy → opcje wysyłki → domyślne ustawienia sklepu → klucz publiczny.
Wszystko wyszukiwane po nazwie / kodzie / wartości / tytule; istniejące aktualizowane tylko przy różnicy.
Na końcu log liczności encji i `created N, updated M`.

Mapowanie konfiguracji:

| `config/*.json` | Medusa v2 |
|---|---|
| `currency`, `sellingCountries` | region „Polska” (`currency_code`, `countries`), waluta sklepu |
| `pricesIncludeTax` | preferencja cen `is_tax_inclusive` dla regionu i waluty (ceny brutto) |
| `taxRates[class=""]` | domyślna stawka regionu podatkowego kraju (`tp_system`) |
| `taxRates[class≠""]` | typ produktu o nazwie stawki (np. „VAT 8%”) + stawka z regułą `product_type` — produkt dostaje stawkę przez swój typ |
| `payments` | `bacs`/`cod` → `pp_system_default` (płatność ręczna); id `pp_*` przechodzą wprost; inne (np. `ecomm_p24`) → ostrzeżenie, provider instaluje moduł płatności |
| `shippingZones[].methods[type=flat_rate]` | opcja w strefie zestawu „dostawa”, cena `cost` + cena 0 z regułą `item_total >= freeShippingFrom` |
| `methods[type=local_pickup]` | opcja w zestawie typu `pickup` |
| `pickupPoint`, `etaDays`, `freeShippingFrom` | `shipping_option.metadata` (`ecomm_requires_pickup_point`, `ecomm_pickup_point_provider`, `ecomm_eta_days`, `ecomm_free_shipping_from`) i `region.metadata.ecomm_free_shipping_threshold` |

Ograniczenie: typ produktu pełni rolę klasy VAT (Medusa v2 nie ma klas podatkowych; reguły stawek wskazują
produkt, typ produktu albo opcję wysyłki). Produkt może mieć jeden typ.

## Zgodność z prawem PL (parytet z mu-pluginem Woo)

- **Omnibus** — moduł `ecommPriceHistory` zapisuje migawki ceny efektywnej (cena wyliczona dla domyślnego
  regionu, z cennikami `sale`) przy zdarzeniach produktu/wariantu/cennika i co godzinę (job — promocje
  startujące/kończące się datą nie emitują zdarzeń). Najniższa cena z 30 dni przed bieżącą trafia do
  `variant.metadata.ecomm_lowest_price_30d` (grosze); szczegóły: `GET /store/ecomm/products/:id/price-history`.
  Historia starsza niż 90 dni jest przycinana.
- **Kaucja** — `variant.metadata.ecomm_deposit` (grosze/szt.). Hook `refreshCartItemsWorkflow.beforeRefreshingPaymentCollection`
  (każda zmiana koszyka) i `createCartWorkflow.cartCreated` utrzymują jedną linię „Kaucja za opakowania”
  (`metadata.ecomm_kind = "deposit"`, qty 1, cena własna, `is_discountable: false`, typ „Kaucja (poza VAT)” → VAT 0%).
  Medusa v2 nie ma ogólnych opłat koszyka — linia niestandardowa to najprostsza poprawna droga: wlicza się w
  `total`, kwotę płatności i przechodzi na zamówienie.
- **Zgody i faktura** — storefront zapisuje w `cart.metadata` `ecomm_consents`, `ecomm_invoice`,
  `ecomm_pickup_point_id`; Medusa kopiuje `cart.metadata` na zamówienie, subscriber `order.placed` dopisuje
  `ecomm_consent_at` i normalizuje NIP.

## Luki

- Płatności PL (P24/PayU) — osobny moduł/provider; tutaj tylko `pp_system_default`.
- Paczkomat jest w `cart.metadata.ecomm_pickup_point_id`; brak providera fulfillmentu InPost, który
  odrzuca opcję paczkomatową bez punktu (walidacja w storefroncie / przyszły provider).
- Omnibus liczony dla waluty domyślnego regionu, na podstawie cen bez grup klientów (ceny B2B z price list
  grup nie są „ceną publiczną”). Kwota w tej samej podstawie co ceny (brutto przy `pricesIncludeTax`).
- Darmowa dostawa liczy `item_total` łącznie z kaucją.
- Zmiana `ecomm_deposit` wariantu nie przelicza istniejących koszyków do ich następnej zmiany.
