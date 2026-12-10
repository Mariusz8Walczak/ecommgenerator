# 03 — Specyfikacja wkładu: jakie dane są potrzebne

Ten dokument mówi, **co trzeba dostarczyć**, żeby generator dał kompletny i powtarzalny wynik. Każda sekcja = jeden krok wizarda = jeden blok w `ecomm.manifest.yaml`.

Legenda: **W** — wymagane (bez tego nie generujemy) · **Z** — zalecane (bez tego wynik ma luki oznaczone `TODO` w briefie) · **O** — opcjonalne.

Zasada: jeśli czegoś nie wiesz, wybierz `unknown` — generator wpisze to do sekcji „Otwarte pytania” w briefie i do taskplanu jako zadanie, zamiast zgadywać.

---

## A. Projekt i klient (`project`)

| Pole | Poziom | Przykład / uwagi |
|---|---|---|
| `slug` | W | `drewniane-zabawki` — nazwa repo `shop-<slug>`, tylko `a-z0-9-` |
| `name` | W | nazwa sklepu / marki |
| `client.legalName`, `client.nip`, `client.address` | W | do regulaminu, stopki, faktur |
| `owner` | W | kto po naszej stronie odpowiada |
| `contact.email`, `contact.phone` | Z / O | kontakt sklepu widoczny w stopce storefrontu |
| `startDate`, `targetLaunchDate` | Z | jedyne daty, jakich używa generator |
| `budgetTier` | Z | `s` / `m` / `l` / `enterprise` — wpływa na rekomendację platformy |
| `goal` | W | 1–3 zdania: po co ten sklep (nowy kanał, zastąpienie starego, B2B…) |
| `license.spdx`, `license.holder`, `license.year` | O | `MIT` / `proprietary`; rok podany jawnie (generator nie czyta zegara). Wszystkie trzy znane → plik `LICENSE` (plik użytkownika, tworzony raz) |

## B. Co sprzedajemy (`catalog`)

| Pole | Poziom | Uwagi |
|---|---|---|
| `niche` | Z | branża z `registry/niches.yaml` (np. `furniture`, `cold-pressed-juice`, `fashion`) — wybiera preset szablonu; alkohol, tytoń/fajki wodne/e-papierosy i CBD są poza zakresem fabryki |
| `productTypes` | W | `physical` / `digital` / `service` / `subscription` / `configurable` / `made-to-order` (zbiór) |
| `categories` | W | drzewo kategorii (max 3 poziomy) — nawet robocze |
| `skuCount` | W | rząd wielkości: `<50`, `50-500`, `500-5k`, `5k-50k`, `>50k` |
| `variants` | W | czy są warianty i po jakich atrybutach (kolor, rozmiar, drewno…) |
| `attributes` | Z | lista atrybutów filtrowalnych |
| `configurator` | O | czy produkt się konfiguruje (np. wymiary na zamówienie, grawer) — opis reguł |
| `pricing` | W | brutto/netto, stawki VAT, ceny B2B, cenniki per grupa klientów, promocje |
| `stock` | Z | źródło stanów (ręcznie / ERP / hurtownia), backorder, made-to-order z czasem realizacji |
| `productData.source` | W | skąd bierzemy produkty: `woocommerce-api` / `csv` / `xlsx` / `feed-xml` / `manual` |
| `productData.sampleFile` | Z | **próbka 10–20 produktów** w formacie źródłowym — bez tego mapowanie pól to zgadywanie |
| `media` | Z | gdzie są zdjęcia, ich jakość, czy są zdjęcia aranżacyjne |

## C. Klienci i rynki (`market`)

| Pole | Poziom | Uwagi |
|---|---|---|
| `segments` | W | `b2c` / `b2b` / oba; dla B2B: rejestracja z akceptacją, NIP, limity kupieckie, ceny indywidualne |
| `countries` | W | ISO-3166, np. `[PL]`, `[PL, DE, CZ]` |
| `languages` | W | np. `[pl]`, `[pl, en, de]` |
| `currencies` | W | ISO-4217 |
| `personas` | Z | 1–3 typowych kupujących (kto, czego szuka, co go blokuje) |
| `competitors` | O | 2–5 URL-i konkurentów/inspiracji |

## D. Elementy sklepu (`features`) — wybór z rejestru modułów

Zaznaczasz moduły z listy (`registry/modules`). Każdy moduł ma implementację per platforma albo flagę „brak” (wtedy rekomender to uwzględnia).

- **Płatności**: Przelewy24, PayU, BLIK, Stripe, PayPal, przelew tradycyjny, za pobraniem, raty/BNPL (PayPo, Twisto), leasing B2B
- **Dostawy**: InPost Paczkomaty, InPost Kurier, DPD, DHL, GLS, Orlen Paczka, Poczta Polska, odbiór osobisty, transport gabarytowy/własny, darmowa dostawa od progu
- **Faktury/księgowość**: Fakturownia, wFirma, inFakt, Subiekt/InsERT, KSeF
- **Marketplace/feedy**: Allegro, Ceneo, Google Merchant Center, Meta Catalog
- **Marketing**: newsletter (MailerLite, GetResponse, Klaviyo), kody rabatowe, program lojalnościowy, porzucony koszyk, opinie (Trusted Shops, Opineo, Google)
- **Katalog**: wyszukiwarka z filtrami, porównywarka, lista życzeń, produkty powiązane, konfigurator, pakiety/zestawy
- **Konto**: konto klienta, zakup bez rejestracji, logowanie social, konta firmowe B2B
- **Treści**: blog, poradniki, landing pages, FAQ, strony kategorii z treścią SEO
- **Inne**: wielojęzyczność, multi-currency, zapytanie o wycenę (RFQ), próbki, personalizacja (grawer), subskrypcje, gift cards

## E. Obecna strona (`currentSite`) — kluczowe przy migracji

| Pole | Poziom | Uwagi |
|---|---|---|
| `url` | W (jeśli istnieje) | |
| `platform` | W | np. `woocommerce` + wersja WP/Woo |
| `theme` | Z | nazwa i wersja motywu, czy potomny, czy kupiona licencja |
| `plugins` | Z | lista wtyczek (WP: *Narzędzia → Zdrowie witryny → Informacje* → kopiuj) |
| `access` | Z | **klucze WooCommerce REST tylko do odczytu** (`secretRef`), dostęp do GA4 i Search Console (do odczytu) |
| `whatWorks` / `whatHurts` | W | co jest dobre, co boli — z perspektywy biznesu |
| `screenshots` | Z | zrzuty kluczowych stron: home, kategoria, produkt, koszyk, checkout, konto |
| `traffic` | Z | sesje/mies., konwersja, AOV, top 20 URL-i z ruchem (do przekierowań) |
| `migrate` | W | co przenosimy: `products`, `categories`, `customers`, `orders`, `reviews`, `coupons`, `content`, `redirects` (zbiór) |

## F. Marka i wygląd (`brand`)

| Pole | Poziom | Uwagi |
|---|---|---|
| `logo` | W | SVG (najlepiej) albo PNG ≥ 1000 px |
| `colors` | W | primary, secondary, accent (hex); jeśli brak — z logo / obecnej strony |
| `fonts` | Z | nazwy fontów (Google Fonts lub pliki z licencją web) |
| `tone` | Z | 3 przymiotniki opisujące markę (np. „ciepła, rzemieślnicza, konkretna”) |
| `tagline` | O | hasło marki (stopka, meta description) |
| `announcement` | O | tekst paska ogłoszeń nad nagłówkiem |
| `references` | O | 2–3 sklepy, które się podobają, i za co |

## G. Szablon (`template`)

| Pole | Poziom | Uwagi |
|---|---|---|
| `choice` | W | `auto` (rekomender wybiera z rejestru) albo id szablonu React (v1: `atelier`) |
| `preset` | Z | preset szablonu (np. `furniture`, `fashion`, `minimal`) albo `auto` |
| `headerVariant`, `productCardVariant` | O | warianty z presetu do nadpisania |
| `pages` | Z | które typy stron w v1: home, kategoria, produkt, koszyk, checkout, konto, blog, o nas, kontakt, FAQ, landing |

## H. Prawo i zgodność (`legal`) — PL/UE

| Pole | Poziom | Uwagi |
|---|---|---|
| `terms`, `privacyPolicy`, `returns` | W | mamy gotowe / generujemy szkic do weryfikacji przez prawnika / dostarcza klient |
| `omnibus` | W (UE) | historia najniższej ceny z 30 dni przy promocjach — wymaga modułu |
| `consentMode` | W | baner cookies + Google Consent Mode v2 (CMP: Cookiebot, CookieYes, własny) |
| `accessibility` | Z | wymóg EAA (European Accessibility Act, od 28.06.2025) — dla mikroprzedsiębiorstw zwolnienie; zaznacz status firmy |
| `ageRestricted`, `regulatedProducts` | O | alkohol, suplementy, wyroby medyczne itp. |

## I. Integracje i dane (`integrations`)

| Pole | Poziom | Uwagi |
|---|---|---|
| `erp` / `wms` / `pim` | Z | system, kierunek synchronizacji (produkty, stany, zamówienia), częstotliwość |
| `analytics` | W | GA4 id, GTM id, Meta Pixel, Google Ads — `secretRef` lub id |
| `email` | Z | transakcyjne (SMTP / Postmark / SES), nadawca, domena |
| `crm` | O | |

## J. Infrastruktura (`infra`)

| Pole | Poziom | Uwagi |
|---|---|---|
| `domain` | W | domena produkcyjna + kto zarządza DNS |
| `hosting` | Z | dla Woo/Medusa: obecny hosting / VPS / zarządzany; dla Shopify: nie dotyczy |
| `environments` | Z | `local`, `staging`, `production` |
| `deploy` | Z | `docker-caddy` → `Dockerfile`, `.dockerignore`, `deploy/docker-compose.yml`, `deploy/Caddyfile` (HTTPS, nagłówki bezpieczeństwa, CSP), `docs/deploy.md` — pliki użytkownika, tworzone raz; `none` → brak |
| `accounts` | W dla SaaS | Shopify: dostęp do sklepu/Partner org; GitHub: na razie nie dotyczy (repo lokalne) |
| `secrets` | — | **nigdy wartości** — tylko nazwy (`secretRef: P24_CRC_KEY`) |

## K. Platforma (`platform`)

| Pole | Poziom | Uwagi |
|---|---|---|
| `choice` | W | `auto` / `woocommerce` / `medusa` / `shopify` / `shopware` |
| `constraints` | Z | np. „klient chce zostać na WordPressie”, „zespół zna tylko Shopify”, „musi być open-source”, „rynek DACH, potrzebny Shopware” |

## L. Organizacja pracy (`delivery`)

| Pole | Poziom | Uwagi |
|---|---|---|
| `taskManager.projectSlug` | Z | slug projektu w task-managerze (domyślnie = `slug`) |
| `team` | O | kto robi frontend/backend/treści/testy |
| `phases` | O | domyślnie: Discovery → Setup → Catalog → Checkout → Content → QA → Launch |

---

## Minimalny wkład, żeby w ogóle wystartować

Jeśli chcesz zacząć szybko, to wystarczy **A + B (bez próbki) + C + D + K=auto + E.whatWorks/whatHurts**. Wszystko inne trafi do „Otwartych pytań” i do taskplanu jako zadania discovery.

## Checklist dla pilota (faza 11 — pilot definiujemy na końcu, Q1)

Do przygotowania od Ciebie:

1. URL sklepu i krótko: co sprzedajecie, dla kogo, ile SKU, warianty.
2. Eksport listy wtyczek i nazwa motywu (Zdrowie witryny → Informacje → „Skopiuj informacje do schowka”).
3. Klucz WooCommerce REST **read-only** (WooCommerce → Ustawienia → Zaawansowane → REST API) — trzymamy w `.env`, nie w repo.
4. Eksport 20 produktów (CSV z WooCommerce) — różne typy: prosty, wariantowy, z promocją.
5. Zrzuty ekranu: home, kategoria, produkt, koszyk, checkout.
6. Top 20 URL-i z ruchu (GA4 lub Search Console) — do mapy przekierowań.
7. Lista: płatności, dostawy, faktury, integracje, które działają dziś.
8. Co działa / co boli (po 3–5 punktów).
9. Preferowany preset szablonu (katalog: `docs/reference/woodmart-demos.md`).
