# 07 — Pokrycie ekosystemu: boilerplaty, instalator i czego brakuje

## Model pracy (potwierdzony 2026-12-08)

> Mamy **boilerplaty** i dostosowujemy je do potrzeb klienta, ale budujemy je przez **instalator**, który tworzymy.

| Pojęcie | U nas |
|---|---|
| Boilerplate | starter backendu platformy (`starters/<platform>/`) + storefront React z szablonem `atelier` i presetem |
| Dostosowanie do klienta | manifest (dane, moduły, marka, preset) → parametryzacja boilerplate'u; potem `overrides/` w repo sklepu |
| Instalator | `ecomm` CLI (`ecomm new` interaktywnie, `ecomm generate` z pliku) + wizard; oba wołają ten sam rdzeń |
| Powtarzalność | ten sam manifest + wersja instalatora ⇒ ten sam boilerplate (ADR-002, ADR-003) |

## Backendy — co mamy, czego brakuje

| System | Licencja / koszt | Headless API | Znaczenie w PL | Status u nas | Rekomendacja |
|---|---|---|---|---|---|
| WooCommerce | open-source, darmowy | Store API + REST | bardzo duże | ✅ backend | — |
| Medusa v2 | open-source, darmowy | Store API | niszowe, rosnące | ✅ backend | — |
| Shopify | SaaS, abonament | Storefront API | średnie | ✅ backend | — |
| Shopware 6 | open-source (+ płatne plany) | Store API | średnie, silne w DACH | ✅ backend (ADR-007) | — |
| **PrestaShop** | open-source, darmowy | Webservice API (słabe pod headless) | **bardzo duże** | ❌ brak | **Dodać jako źródło migracji teraz**; jako backend dopiero, gdy będzie klient (headless wymaga własnego modułu API) |
| **Shoper** | SaaS PL | REST API | **duże** | ❌ brak | **Źródło migracji** (import produktów, kategorii, klientów, URL-i) |
| **IdoSell** | SaaS PL | REST API | duże (większe sklepy) | ❌ brak | **Źródło migracji** |
| Magento Open Source / Mage-OS | open-source, ciężki | GraphQL (dobre) | średnie (duże sklepy) | ❌ brak | Źródło migracji; backend tylko na żądanie |
| Sylius | open-source, Symfony | API Platform (dobre) | małe | ❌ brak | Kandydat na 5. backend, jeśli potrzebny będzie custom B2B w Symfony |
| Saleor | open-source, Python | GraphQL (bardzo dobre) | małe | ❌ brak | Nie teraz (nowy stack) |
| Vendure | open-source, TypeScript | GraphQL (bardzo dobre) | małe | ❌ brak | Nie teraz (dubluje Medusę) |

**Wniosek:** w backendach nie brakuje niczego krytycznego — 4 platformy pokrywają: ekosystem WordPress, Node open-source, SaaS i mid-market/B2B. Każdy dodatkowy backend to koszt utrzymania (adapter + klient + implementacje wszystkich modułów). **Największa luka to migracje** z systemów popularnych w Polsce: PrestaShop, Shoper, IdoSell.

## Systemy towarzyszące — tu są realne braki

Sklep headless potrzebuje kilku rzeczy, których platforma sama nie daje albo daje słabo. Proponuję je jako **moduły rejestru** (opcjonalne, wybierane w kroku „Elementy sklepu”):

| Obszar | System (darmowy, jeśli się da) | Po co | Priorytet |
|---|---|---|---|
| **Integrator zamówień / marketplace** | **BaseLinker** (SaaS PL) | Allegro, kurierzy, faktury, stany w jednym miejscu — standard w polskim e-commerce | **wysoki** |
| **E-faktury** | integracja z **KSeF** przez program fakturowy (Fakturownia, wFirma, inFakt…) | obowiązkowe e-fakturowanie B2B w Polsce | **wysoki** (moduły faktur muszą to mieć) |
| CMS treści | **Payload CMS** (open-source, TS) | blog, landingi, strony dla Medusy (Woo ma WordPress, Shopware ma własny CMS, Shopify ma strony) | średni |
| Wyszukiwarka | **Meilisearch** / Typesense (open-source) | szybkie wyszukiwanie z literówkami i facetami przy dużych katalogach | średni (reguła: `skuCount ≥ 5k`) |
| Optymalizacja obrazów | **imgproxy** (open-source) | WebP/AVIF, rozmiary — wspólne dla wszystkich backendów, wprost pod Core Web Vitals | średni |
| PIM | Akeneo CE / Pimcore (open-source) | duże katalogi, wiele kanałów | niski (na żądanie) |
| Analityka bez cookies | Umami / Plausible (open-source) | uzupełnienie GA4 przy restrykcyjnym consent | niski |
| Deploy | Coolify (open-source PaaS) | jedno miejsce do stawiania Docker Compose na VPS | niski (poza zakresem v1, ale dobry kandydat na „produkcję”) |

## Co proponuję zmienić w planie

1. **Nowa kategoria w rejestrze: `migration-sources/`** — WooCommerce, PrestaShop, Shoper, IdoSell, Magento, Shopify, CSV. Każde źródło = importer do wspólnego formatu pośredniego (produkty, warianty, kategorie, klienci, zamówienia, URL-e), a z niego import do dowolnego backendu. Jedno źródło × cztery backendy zamiast szesnastu ścieżek.
2. **Moduły towarzyszące**: `integration.baselinker`, `content.payload-cms`, `search.meilisearch`, `media.imgproxy`; moduły faktur oznaczone `ksef: true/false`.
3. **5. backend — nie teraz.** Zostawiamy decyzję do pierwszego klienta, który go potrzebuje (najbardziej prawdopodobny: PrestaShop przy kliencie, który chce zostać na Presta; Sylius przy niestandardowym B2B).

Decyzje do potwierdzenia: Q14–Q16 w `05-open-questions.md`.
