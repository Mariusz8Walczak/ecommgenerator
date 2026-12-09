# Backend WooCommerce — Przykład Meble

WordPress + WooCommerce w Dockerze jako panel i API. Klient widzi storefront React (`../storefront`).

## Start

```bash
cp .env.example .env            # uzupełnij hasła (tylko lokalnie, nigdy do repo)
docker compose up -d
MSYS_NO_PATHCONV=1 docker compose run --rm wpcli /ecomm/scripts/provision.sh   # idempotentny
MSYS_NO_PATHCONV=1 docker compose run --rm wpcli /ecomm/scripts/seed-demo.sh   # opcjonalnie: dane demo
```

`MSYS_NO_PATHCONV=1` jest potrzebne tylko w Git Bash na Windows.

## Pliki

| Plik | Właściciel | Opis |
|---|---|---|
| `config/store.json` | generator | waluta, kraje, VAT, strony prawne, płatności natywne — z manifestu |
| `config/plugins.json` | generator | wtyczki z przypiętymi wersjami — z modułów |
| `config/shipping.json` | zespół sklepu | strefy, metody i koszty wysyłki |
| `mu-plugins/ecomm-headless.php` | generator | Omnibus (najniższa cena 30 dni), kaucja, CORS — w Store API jako `extensions.ecomm` |
| `config/product-mapping.json` | zespół sklepu | mapowanie kolumn CSV klienta na pola produktu |
| `importer/` | generator | import produktów (CSV albo obecny sklep WooCommerce), idempotentny po SKU |
| `data/` | — | pliki klienta do importu; poza repo (`.gitignore`) |
| `mu-plugins/ecomm-p24.php` | generator | bramka Przelewy24 (REST API v1): rejestracja transakcji, przekierowanie, opłacenie zamówienia tylko po zweryfikowanym powiadomieniu |

## Przelewy24

Bramka `ecomm_p24` jest widoczna w checkoucie dopiero, gdy w `.env` są `P24_MERCHANT_ID`, `P24_API_KEY` i `P24_CRC_KEY` (opcjonalnie `P24_POS_ID`; `P24_SANDBOX=1` to sandbox, `0` produkcja). Wartości tylko w `.env` / menedżerze sekretów.

- Adres powiadomień (urlStatus): `<WP_URL>/wp-json/ecomm/v1/p24/status` — musi być osiągalny z internetu (produkcja i sandbox).
- Powrót klienta (urlReturn): `<STOREFRONT_ORIGIN>/dziekujemy/<id zamówienia>`.
- Zamówienie zmienia status na opłacone wyłącznie po powiadomieniu z poprawnym podpisem i udanym `transaction/verify`; odrzucone powiadomienia trafiają do notatek zamówienia.

## Import produktów

Źródło w manifeście: `woocommerce-api`. Import jest idempotentny po SKU: ponowne uruchomienie aktualizuje zmienione produkty i nie tworzy duplikatów. Slugi ze źródła są zachowane, atrybuty trafiają do globalnych taksonomii (filtry w storefroncie), zdjęcia są pobierane raz na adres.

```bash
# CSV: dopasuj config/product-mapping.json do pliku klienta, plik połóż w data/
MSYS_NO_PATHCONV=1 docker compose run --rm wpcli /ecomm/scripts/import-products.sh csv /ecomm/data/produkty.csv --dry-run
MSYS_NO_PATHCONV=1 docker compose run --rm wpcli /ecomm/scripts/import-products.sh csv /ecomm/data/produkty.csv
```

Przykład formatu: `importer/sample-products.csv` (warianty = wiersze z `SKU rodzica`).

Z obecnego sklepu WooCommerce (REST API v3, klucz **tylko do odczytu** w `.env`: `CURRENT_WC_KEY`, `CURRENT_WC_SECRET`):

```bash
MSYS_NO_PATHCONV=1 docker compose run --rm wpcli /ecomm/scripts/import-products.sh woo https://adres-obecnego-sklepu --dry-run
```

## Wtyczki do instalacji ręcznej

Nie ma ich na wordpress.org albo wersja nie jest jeszcze przypięta w rejestrze fabryki:

- **Fakturownia dla WooCommerce (integracja dostawcy)** (moduł `invoicing.fakturownia`) — Brak na wordpress.org (sprawdzone 2026-12-08) — integracja z panelu Fakturowni, wersja do przypięcia przy wdrożeniu.
- **MailerLite / GetResponse for WooCommerce** (moduł `marketing.newsletter`)
- **Table Rate Shipping** (moduł `shipping.pallet-own-transport`)
