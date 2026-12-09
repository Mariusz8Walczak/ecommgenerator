# PRD-006 — Adapter WooCommerce (pierwszy adapter, wzorzec dla pozostałych)

## Cel
Z manifestu powstaje repo sklepu z backendem WooCommerce (WordPress jako panel i źródło danych) i naszym storefrontem React (PRD-011). Całość uruchamia się lokalnie jedną komendą. Front to nie motyw WordPressa (ADR-006).

## Zakres repo sklepu
```
backend/docker-compose.yml       WordPress (wersja przypięta) + MariaDB + WP-CLI + Mailpit
backend/composer.json / lock     WooCommerce i wtyczki z modułów z wpackagist, przypięte
backend/scripts/provision.sh     idempotentny: WP, Woo, wtyczki, ustawienia, klucze API, CORS
backend/config/*.json            ustawienia sklepu (waluta, kraje, VAT, wysyłki), strony prawne
backend/scripts/import-products.*  z CSV lub REST obecnego sklepu (read-only)
storefront/                      wspólny storefront React (PRD-011) + commerce-clients/woocommerce
docker-compose.yml               całość: backend + storefront
```

## Wymagania funkcjonalne
| Id | Wymaganie |
|---|---|
| FR-006-01 | `docker compose up` + `backend/scripts/provision.sh` ⇒ działający backend i storefront na `localhost` bez ręcznych kroków (poza sekretami w `.env`). |
| FR-006-02 | Provisioning idempotentny: drugie uruchomienie nie zmienia stanu. |
| FR-006-03 | Wtyczki z wpackagist (composer, przypięte wersje). Płatne wtyczki — z prywatnego źródła przez `secretRef`, nigdy w repo. Motyw WordPressa: minimalny (headless), bez WoodMart. |
| FR-006-04 | Ustawienia Woo (waluta, kraje, podatki, strefy wysyłki, HPOS) z `config/*.json` przez WP-CLI. |
| FR-006-05 | Import produktów: mapowanie kolumn w `config/product-mapping.json` (generowane z próbki, `owner: user`); zachowanie slugów. |
| FR-006-06 | Klient `commerce-clients/woocommerce`: katalog i koszyk przez **WooCommerce Store API** (`/wp-json/wc/store/v1`, nonce/Cart-Token), konto i zamówienia przez REST z uwierzytelnieniem; CORS i ciasteczka skonfigurowane w provisioningu. |
| FR-006-07 | Moduły PL: płatności P24/PayU (przekierowanie do bramki z zamówienia Woo), InPost (wybór paczkomatu w naszym checkoucie, zapis w metadanych zamówienia), Fakturownia, Omnibus (najniższa cena z 30 dni wystawiona do API) — każdy z instrukcją w `docs/02-architecture.md`. |
| FR-006-08 | Skille sklepu: `shop-woocommerce-ops`, `shop-storefront`, `shop-data-migration`, `shop-launch`. |
| FR-006-09 | Lista wtyczek wymaganych do działania headless (np. rozszerzenie Store API o pola modułów) w rejestrze, z wersjami. |

## Kryteria akceptacji
- Na czystej maszynie z Dockerem: od klonu do produktu w koszyku na storefroncie `atelier` < 30 min.
- Checkout do bramki testowej P24/PayU z wybranym paczkomatem; zamówienie widoczne w panelu Woo z paczkomatem.
- Snapshot repo sklepu dla fixture'a `woo-furniture` w `fixtures/snapshots/`.

## Ryzyka
- Wtyczki płatności i dostaw PL są pisane pod klasyczny checkout Woo — w headless trzeba spiąć je przez zamówienie + przekierowanie. **Spike w fazie 3b** (ECOMMGEN: „headless checkout spike”).
- Wydajność Store API przy dużych katalogach — cache po stronie storefrontu (SSR + revalidate).

## Zależności
PRD-003, PRD-004, PRD-011, ADR-006.

## Status (2026-12-09)
Zrobione — backend:
- `starters/woocommerce`: Docker Compose z przypiętymi obrazami: `wordpress:7.1.5-php8.4-apache`, `wordpress:cli-3.0.1-php8.4`, `mariadb:11.8.10`, `axllent/mailpit:v1.34.1`.
- Idempotentny `scripts/provision.sh`; mu-plugin `ecomm-headless.php` z Omnibusem, kaucją jako opłatą w koszyku i CORS — wystawia je w Store API jako `extensions.ecomm`.
- Dane demo: `scripts/seed-demo.sh`.

Generator (v0.2.0) tworzy w sklepie WooCommerce katalog `backend/`:
- `config/store.json` i `config/plugins.json` są generowane z manifestu i modułów;
- `config/shipping.json` należy do zespołu sklepu (`owner: user`).

Zmierzone: od `docker compose up` (obrazy już pobrane) do skonfigurowanego Woo 11.3.1 ok. 30 s. Drugi i trzeci przebieg provisioningu nic nie zmieniają. Store API zwraca `lowest_price_30d` i `deposit`; kaucja jest wliczona w `total_price`.

Wtyczki PL:
- przypinamy tylko te zweryfikowane na wordpress.org: WooCommerce 11.3.1, `inpost-for-woocommerce` 2.0.2;
- Fakturowni nie ma na wordpress.org — trafia do „instalacji ręcznej” w `backend/README.md`.

Przelewy24 (FR-006-07, generator v0.3.0, rejestr 2026.12.2):
- oficjalnej wtyczki P24 nie ma na wordpress.org, więc fabryka ma własną bramkę `mu-plugins/ecomm-p24.php` (id `ecomm_p24`, REST API P24 v1 — ściąga: `docs/reference/przelewy24-api.md`); generator kopiuje ją i dopisuje `ecomm_p24` do `config/store.json` tylko przy module `payment.przelewy24`;
- Store API przyjmuje `payment_method: "ecomm_p24"` bez rejestracji typu płatności dla bloków — w Woo 11.3 checkout sprawdza tylko `get_available_payment_gateways()`, a `process_payment()` woła `StoreApi\Legacy`; jego `redirect` trafia do `payment_result.redirect_url`;
- zamówienie jest opłacone wyłącznie po powiadomieniu `urlStatus` z poprawnym podpisem, zgodną kwotą/walutą/sessionId i udanym `transaction/verify`; powtórne powiadomienia są idempotentne, odrzucone trafiają do notatek zamówienia;
- sprawdzone E2E na atrapie P24 (`starters/woocommerce/dev/fake-p24`, poza sklepami): koszyk → checkout przez storefront → strona P24 → powiadomienie → status `processing`; zły podpis lub kwota → zamówienie zostaje `pending` z notatką.

PayU (FR-006-07, generator v0.5.0, rejestr 2026.12.4):
- moduł `payment.payu` → własna bramka `mu-plugins/ecomm-payu.php` (id `ecomm_payu`, REST API PayU 2.1 — ściąga: `docs/reference/payu-api.md`); generator kopiuje ją i dopisuje `ecomm_payu` do `config/store.json` tylko przy tym module; oficjalna wtyczka `woo-payu-payment-gateway` 2.12.3 istnieje, ale wraca na stronę zamówienia WordPressa i trzyma klucze w bazie;
- OAuth `client_credentials` (token w transiencie do wygaśnięcia), `POST /api/v2_1/orders` bez podążania za 302, `extOrderId = {id}-{losowe}`, `continueUrl` na storefront, `notifyUrl = /wp-json/ecomm/v1/payu/notify`;
- zamówienie jest opłacone wyłącznie po powiadomieniu `COMPLETED` z poprawnym `OpenPayu-Signature` (hash surowej treści + drugi klucz, algorytm z nagłówka), zgodnym POS, `extOrderId`, `orderId` PayU, kwotą i walutą; `CANCELED` → `failed` (gdy ostatnia próba i nieopłacone); powtórzenia idempotentne; odrzucone → 400 + notatka;
- sprawdzone E2E 2026-12-09 na atrapie (`starters/woocommerce/dev/fake-payu`, poza sklepami): Store API i storefront (`/zamowienie` pokazuje „PayU”) → strona PayU → powiadomienie → `processing`; zły podpis i zła kwota → `pending` z notatką; anulowanie → `failed`; powtórne powiadomienie → 200 bez zmian; Przelewy24 działa bez zmian.

Import produktów (FR-006-05, generator v0.3.0):
- `backend/importer/` + `scripts/import-products.sh`: źródło CSV (mapowanie kolumn w `config/product-mapping.json`, plik zespołu sklepu) albo obecny sklep WooCommerce (REST v3, klucz tylko do odczytu `CURRENT_WC_KEY`/`CURRENT_WC_SECRET`);
- idempotentny po SKU (hash rekordu w `_ecomm_import_hash`): drugi przebieg = 0 zmian; zmiana ceny w CSV = 1 aktualizacja; `--dry-run` pokazuje plan bez zapisu;
- produkty proste i wariantowe (warianty = wiersze z `SKU rodzica`), ścieżki kategorii, globalne atrybuty `pa_*` (filtry storefrontu), kaucja `_ecomm_deposit`, zdjęcia pobierane raz na adres źródłowy; slugi zachowane;
- sprawdzone E2E: CSV 6 rekordów → Store API → strony produktów w storefroncie (warianty, kaucja); import z drugiej instancji Woo (5 rekordów, warianty bez duplikatów, historia cen Omnibus zachowana);
- dane klienta (`backend/data/`) są w `.gitignore`.

Paczkomaty InPost (FR-006-07, generator v0.4.0–0.4.1, rejestr 2026.12.3):
- `mu-plugins/ecomm-inpost.php` (moduł `shipping.inpost`): `GET /wp-json/ecomm/v1/pickup-points?method=&q=` — pośrednik do API punktów InPost (kod paczkomatu, kod pocztowy → najbliższe, miasto), cache 1 h; paczkomaty i PaczkoPunkty przyjmujące paczki paczkomatowe (`POP-…`);
- które stawki wymagają punktu: `config/shipping.json` → `"pickupPoint": "inpost"` → opcja `ecomm_pickup_rates` (apply-store-config dopasowuje metody po typie i tytule) → `extensions.ecomm.shipping_rates` w koszyku;
- checkout odrzuca brak punktu (`ecomm_pickup_point_required`) i nieistniejący kod (`ecomm_pickup_point_unknown`); przy niedostępnym API przyjmuje poprawny kod z notatką do weryfikacji; zamówienie ma `_ecomm_pickup_point(_address)`, adres dostawy = paczkomat, notatkę, pole w panelu i w mailach;
- storefront: `CommerceClient.searchPickupPoints` (kontrakt v1 + test kontraktu), `PickupPointPicker` w checkoucie szablonu, trasa `/api/paczkomaty`;
- sprawdzone 2026-12-09: host ShipX `api-shipx-pl.easypack24.net/v1/points` działa bez tokenu, `api.inpost.pl/v1/points` zwraca 403 bez tokenu (stąd `INPOST_POINTS_API` + `INPOST_API_TOKEN` na przyszłość); E2E: koszyk → wyszukanie „Zakopane” → brak punktu = komunikat → wybór ZAK01BAPP → zamówienie z paczkomatem w adresie dostawy;
- zgodność z wtyczką „InPost for WooCommerce” 2.0.2 (przejrzany kod): mu-plugin zapisuje też `_parcel_machine_id` / `_parcel_machine_desc` (wtyczka czyta je przy etykietach — sprawdzone `EasyPack_Helper()->get_locker_id_from_meta()`), provisioning włącza `easypack_enable_metabox_for_all_orders`, a stawki `easypack_parcel_machines*` są traktowane jak paczkomatowe; nadania etykiety nie testowaliśmy (wymaga konta ShipX);
- `extensions.ecomm` w POST /checkout wymaga zarejestrowanego schematu (`CheckoutSchema`), inaczej Store API wycina przestrzeń nazw — dotyczyło też zgód i danych do faktury.

Do zrobienia:
- storefront na kliencie Woo zamiast atrapy — zrobione (2026-12-08);
- import: klienci, zamówienia i przekierowania 301 (FR-006-06), XLSX/feed XML, atrybuty lokalne vs globalne do decyzji per sklep;
- zwroty P24 przez API, BLIK level 0, test na prawdziwym sandboksie P24;
- import produktów (FR-006-05);
- skille sklepu (FR-006-08).
