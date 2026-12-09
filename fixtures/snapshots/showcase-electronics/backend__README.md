# Backend Shopify — Voltaic Supply

Shopify jest backendem (panel, produkty, koszyk, checkout, płatności, podatki). Klient widzi storefront React (`../storefront`), który czyta katalog przez Storefront API i przekierowuje koszyk do checkoutu Shopify. Ten katalog zawiera skrypty Node 22 (bez zależności) konfigurujące sklep przez Admin GraphQL API `2026-10`.

## 1. Ręcznie w Shopify (raz)

1. Sklep: Partner/Dev Dashboard → sklep deweloperski (albo sklep klienta). Konta nie zakłada generator.
2. **Settings → General → Store currency: USD**, jednostka wagi: lb. Waluty sklepu nie da się zmienić przez API.
3. **Settings → Taxes and duties**: ceny **netto** — wyłącz „Include sales tax in product price and shipping rate”.
4. **Aplikacja** w Dev Dashboard (dev.shopify.com → Apps → Create app; od 2026-01-01 nie da się tworzyć custom apps w panelu sklepu). Wygodnie przez Shopify CLI: `shopify app config link` (wybierz aplikację), wpisz zakresy poniżej do `shopify.app.toml` (`[access_scopes] scopes = "…"`), `shopify app deploy` (nowa wersja = Release), potem zainstaluj aplikację w sklepie i zatwierdź zakresy (po każdej zmianie zakresów sklep musi je zatwierdzić ponownie). Aplikacja i sklep muszą być w tej samej organizacji (inaczej `shop_not_permitted`).
5. **Wysyłka do rynków**: lokalizacja magazynu musi wysyłać do krajów każdego rynku — inaczej Storefront API zwraca produkty jako wyprzedane (`MERCHANDISE_OUT_OF_STOCK`) dla kupujących spoza zasięgu wysyłki. Sprawdź w Settings → Shipping and delivery, że rynki z tabeli niżej mają włączoną wysyłkę z tej lokalizacji, i złóż testowy koszyk z adresem w każdym kraju.

Zakresy Admin API:

```
write_products,write_inventory,write_publications,write_markets,write_shipping,write_content,write_online_store_pages,write_discounts,read_locations
```

Zakresy Storefront API (token storefrontu):

```
unauthenticated_read_product_listings,unauthenticated_read_product_inventory,unauthenticated_read_product_tags,unauthenticated_read_checkouts,unauthenticated_write_checkouts,unauthenticated_read_content
```

## 2. Sekrety (.env w katalogu głównym repo, nigdy w gicie)

| Zmienna | Skąd |
|---|---|
| `SHOPIFY_STORE_DOMAIN` | `nazwa.myshopify.com` |
| `SHOPIFY_CLIENT_ID`, `SHOPIFY_CLIENT_SECRET` | Dev Dashboard → aplikacja → Settings. Skrypty same pobierają token (client credentials grant, ważny 24 h). |
| `SHOPIFY_ADMIN_ACCESS_TOKEN` | zamiast pary powyżej: stały token `shpat_…` starej custom app (jeśli sklep ją ma) |
| `SHOPIFY_STOREFRONT_TOKEN` | wypisuje go `npm run provision` (plik `backend/.storefront-token`); typ `public` |

Opcjonalnie `SHOPIFY_PUBLICATION_IDS` (gid kanałów sprzedaży, po przecinku); domyślnie skrypty publikują produkty w kanale aplikacji — tym, który czyta Storefront API.

## 3. Provisioning (idempotentny — można uruchamiać wielokrotnie)

```bash
cd backend
npm run provision        # definicje metafieldów, rynki, wysyłka, odbiór osobisty, strony, kod rabatowy, token Storefront API
npm run seed:demo        # opcjonalnie: 3 produkty demo (fikcyjne marki), w tym jeden w promocji z historią cen
```

Drugie uruchomienie nie wysyła żadnej mutacji, jeśli nic się nie zmieniło. Na końcu skrypt wypisuje listę kroków ręcznych (np. waluta albo ceny netto/brutto niezgodne z manifestem).

Rynki z manifestu:

| Rynek (handle) | Kraje | Waluta |
|---|---|---|
| United States (`us`) | US | USD |
| Germany (`de`) | DE | EUR |

Wysyłka: sklepy z market-driven shipping (`shop.features.marketDrivenShipping`, rollout od 2026-10) dostają stawki na rynkach; pozostałe — w ogólnym profilu dostawy (tam stawki muszą być w walucie sklepu; strefy w innej walucie skrypt zgłasza jako krok ręczny).

## Pliki

| Plik | Właściciel | Opis |
|---|---|---|
| `config/store.json` | generator | waluta, kraje, rynki, ceny netto/brutto, strony, kod rabatowy — z manifestu |
| `config/shipping.json` | zespół sklepu | strefy (per rynek), metody i koszty wysyłki |
| `config/product-mapping.json` | zespół sklepu | mapowanie kolumn CSV klienta na pola produktu |
| `src/` | generator | provisioning, import, Omnibus |
| `data/` | — | pliki klienta do importu; poza repo (`.gitignore`) |

## Import produktów

Idempotentny po handle (`productSet`): ponowne uruchomienie aktualizuje tylko zmienione produkty, identyfikatory wariantów zostają. Zdjęcia: publiczne URL-e z tekstem alternatywnym (kolumna alt) — zdjęcie bez alt jest pomijane z ostrzeżeniem.

```bash
npm run import:products -- data/products.csv --dry-run
npm run import:products -- data/products.csv
```

Przykład formatu: `importer/sample-products.csv` (warianty = wiersze z `Parent SKU`).

## Omnibus: najniższa cena z 30 dni

`npm run price-history` zapisuje zmiany cen wariantów (metafield `ecomm.price_history`) i liczy `ecomm.lowest_price_30d` (JSON per waluta, np. `{"EUR":12900}`), który storefront pokazuje przy przecenie. Uruchamiaj codziennie (cron albo zaplanowany GitHub Action z sekretami repo) — job jest idempotentny.

## Moduły w panelu Shopify (ręcznie)

- **Omnibus (najniższa cena z 30 dni)** — Historia cen w metafieldzie ecomm.price_history, lowest_price_30d (JSON per waluta) w Storefront API; job npm run price-history uruchamiany codziennie.
- **Shopify Payments (karty, Apple Pay, Google Pay, Shop Pay)** — Włączenie i tryb testowy w panelu: Settings → Payments (ręcznie, brak API).
- **Shopify Tax (podatek od sprzedaży w USA)** — Settings → Taxes and duties: rejestracje podatkowe (nexus) ustawia właściciel sklepu ręcznie.
