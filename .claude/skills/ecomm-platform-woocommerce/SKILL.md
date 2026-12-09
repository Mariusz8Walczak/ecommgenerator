---
name: ecomm-platform-woocommerce
description: Platform knowledge for generating and provisioning WooCommerce shops - Docker WordPress stack, WP-CLI provisioning, composer/wpackagist pinned plugins, headless via Store API for our React storefront, WooCommerce REST import/export, Polish payment/shipping/invoicing plugins, HPOS. Use when working on the WooCommerce adapter, starters/woocommerce, or migrating from an existing WooCommerce store.
---

# WooCommerce

## Stos w repo sklepu
- Docker Compose: `wordpress` (obraz z przypiętym tagiem), `db` (MariaDB, przypięta), `wpcli`, `mailpit` do maili lokalnie.
- Wtyczki darmowe przez composer + wpackagist (`wpackagist-plugin/<slug>`), przypięte wersje, `composer.lock` w starterze.
- Płatne wtyczki: zip z prywatnego źródła (`secretRef`), instalowany w provisioningu; nigdy w repo.
- **Front to nasz storefront React** (ADR-006). WordPress działa jako panel + API. Motyw WP minimalny; WoodMart tylko w `woodmart-lab` jako referencja, nigdy w sklepie.

## Provisioning (idempotentny, `scripts/provision.sh`)
1. `wp core is-installed || wp core install …` (dane z `.env`).
2. Język: `wp language core install pl_PL --activate`, to samo dla wtyczek.
3. `wp plugin install/activate` wg `config/plugins.json` (z modułów).
4. Ustawienia Woo przez `wp option update woocommerce_*` / `wp wc` (REST przez CLI): waluta, kraje sprzedaży, ceny z VAT, stawki podatków, strefy i metody wysyłki.
5. Włącz HPOS (High-Performance Order Storage) dla nowych sklepów.
6. Strony (sklep, koszyk, zamówienie, moje konto, regulamin, polityka prywatności) — tworzone, jeśli brak (szukaj po slug), przypisane w opcjach Woo.
7. Headless: CORS dla domeny storefrontu, Store API (`/wp-json/wc/store/v1`, Cart-Token/nonce), klucz REST dla konta/zamówień, przekierowania stron WP na storefront.
8. Permalinks: `/%postname%/`, baza produktu zgodna z obecnym sklepem (ważne dla przekierowań).

## Migracja z istniejącego WooCommerce
- Najprościej: REST API `/wp-json/wc/v3/products` z kluczem read-only, paginacja `per_page=100`; warianty z `/products/<id>/variations`.
- Zachowaj **slugi** produktów i kategorii — wtedy przekierowania są zbędne dla większości URL-i.
- Zdjęcia: pobieraj z URL-i źródłowych w imporcie, nie commituj do repo.
- Klienci i zamówienia: tylko jeśli `currentSite.migrate` to obejmuje; dane osobowe nie trafiają do repo ani do logów.

## Moduły PL — gdzie szukać implementacji
Przelewy24, PayU, InPost (oficjalne wtyczki dostawców), Fakturownia/wFirma/inFakt (oficjalne integracje), Omnibus (wtyczka do historii cen lub funkcja motywu), consent (CMP z Consent Mode v2). Wersje i slugi **weryfikuj** na wordpress.org/wpackagist przed wpisaniem do rejestru.

## Pułapki
- Wtyczki płatności/dostaw PL zakładają klasyczny checkout — w headless: utwórz zamówienie przez Store API, potem redirect do bramki; paczkomat zapisany w meta zamówienia.
- Cron WP: w Dockerze ustaw systemowy cron i `DISABLE_WP_CRON`.
- Uprawnienia plików w wolumenach na Windowsie — używaj nazwanych wolumenów dla `wp-content/uploads`.

## Sprawdzone w praktyce (2026-12-08)
- Obraz `wordpress:cli` uruchamia `wp` jako plik phar i ignoruje `WP_CLI_PHP_ARGS`. Pamięć podnosimy przez `php -d memory_limit=512M` w skrypcie — przy 128 MB aktywacja i konfiguracja Woo kończą się błędem krytycznym.
- Zaraz po świeżej instalacji `wp plugin get … --field=version` potrafi raz się nie udać, bo Woo kończy migracje bazy. Wersję czytamy z nagłówka pliku wtyczki.
- Polecenia `wp` w pętli `while read` dostają `< /dev/null`, inaczej zjadają wejście pętli.
- Git Bash na Windows: `MSYS_NO_PATHCONV=1 docker compose run …`, inaczej `/ecomm/...` zamienia się w ścieżkę Windows.
- Store API: `Cart-Token` przychodzi w nagłówku odpowiedzi `GET /cart`; z nim nonce nie jest potrzebny.
- Rozszerzenie Store API: `woocommerce_store_api_register_endpoint_data` w akcji `woocommerce_blocks_loaded`, namespace `ecomm`.
- Store API checkout (Woo 11.3) przyjmuje każdą bramkę z `get_available_payment_gateways()` — klasyczne `WC_Payment_Gateway` działa bez rejestracji typu płatności dla bloków; `process_payment()` woła `StoreApi\Legacy`, a `['redirect' => …]` wraca jako `payment_result.redirect_url`.
- Klasa bramki w mu-plugin: definiuj w `plugins_loaded` (mu-plugins ładują się przed WooCommerce, `WC_Payment_Gateway` jeszcze nie istnieje).
- Przelewy24: własna bramka `mu-plugins/ecomm-p24.php` (brak wtyczki na wordpress.org), ściąga API w `docs/reference/przelewy24-api.md`, atrapa do E2E w `starters/woocommerce/dev/fake-p24` (uruchamiać z `-p ecomm-fake-p24`, bo `.env` sklepu ustawia `COMPOSE_PROJECT_NAME`).
- PayU: własna bramka `mu-plugins/ecomm-payu.php` (moduł `payment.payu`), ściąga `docs/reference/payu-api.md`, atrapa `starters/woocommerce/dev/fake-payu` (`-p ecomm-fake-payu`). `POST /api/v2_1/orders` odpowiada 302 z JSON — `wp_remote_request` musi mieć `redirection => 0`. Podpis powiadomienia liczymy z surowej treści (`$request->get_body()`), nagłówek w WP: `get_header('openpayu_signature')`.
- `wp eval-file` przez `docker compose run wpcli` poza `provision.sh` też potrzebuje `php -d memory_limit=512M $(command -v wp) …` — inaczej 128 MB i błąd krytyczny przy tłumaczeniach.
- Kontener WordPress nie ma skonfigurowanej poczty (`SMTP_HOST` to tylko stała) — Woo dopisuje do zamówień notatki „Nie udało się wysłać e-maila”.
- Import produktów: `wp eval-file plik.php --dry-run` — WP-CLI traktuje `--flagi` po `eval-file` jako swoje i zgłasza błąd; skrypt przekazuje je jako zwykłe słowa (`dry-run`).
- REST v3 po HTTP wymaga OAuth 1.0a, a Woo liczy podpis od **własnego** adresu (`home_url`). Z Dockera (`host.docker.internal`) podpis się nie zgadza — `CURRENT_WC_CONNECT_URL` podmienia tylko adres połączenia. Po HTTPS wystarcza Basic auth.
- Klucz REST lokalnie: wiersz w `wp_woocommerce_api_keys` z `consumer_key = wc_api_hash(ck_…)` i `permissions = read`.
- `extensions.<namespace>` w `POST /wc/store/v1/checkout` dociera do hooków tylko, gdy namespace ma zarejestrowany schemat dla `CheckoutSchema::IDENTIFIER`. Zagnieżdżone `properties` w schemacie psują walidację (Store API podstawia domyślne wartości i odrzuca je jako zły typ) — używaj `['type' => ['object','null']]`.
- Jedna przestrzeń nazw = jedna rejestracja na endpoint. Kolejne mu-pluginy dokładają dane do koszyka filtrami `ecomm_store_cart_data` / `ecomm_store_cart_schema` (w `ecomm-headless.php`).
- Wyjątek `RouteException` rzucony w `woocommerce_store_api_checkout_update_order_from_request` zwraca klientowi 400 z naszym kodem — tak walidujemy checkout (np. brak paczkomatu).
- InPost Points: `api-shipx-pl.easypack24.net/v1/points` odpowiada bez tokenu; `api.inpost.pl/v1/points` — 403 bez tokenu (2026-12-09). `relative_post_code` ignoruje filtr `type` w praktyce i zwraca też PaczkoPunkty `POP-…` (przyjmują paczki paczkomatowe).
- Wtyczka „InPost for WooCommerce” 2.0.2: paczkomat w meta zamówienia `_parcel_machine_id` (+ `_parcel_machine_desc`); metody `easypack_parcel_machines*` i `easypack_shipping_courier*`; checkout blokowy czyta `extensions.inpost['inpost-parcel-locker-id']` z surowego body albo sesję `inpost_pl_wc_paczkomat`; panel etykiet przy obcych metodach tylko z opcją `easypack_enable_metabox_for_all_orders = yes`.
