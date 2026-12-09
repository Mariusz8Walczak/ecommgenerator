# PRD-012 — Trzy publiczne sklepy pokazowe na Shopify (rynek US)

## Cel
Trzy publiczne repozytoria `shop-<slug>` wygenerowane przez fabrykę, każde z działającym demo. Mają dowodzić czterech rzeczy, w kolejności, w jakiej zobaczy je oceniający:
1. jakość storefrontu (UX, wydajność, dostępność),
2. zgodność z przepisami US i UE wbudowana w produkt,
3. inżynieria: determinizm, kontrakty, testy, ADR,
4. to, że wszystko powstało z jednego silnika, a nie trzema ręcznymi projektami.

Decyzje: ADR-009 (repa), ADR-010 (compliance), ADR-011 (rekomendacje), ADR-012 (dostępność).

## Użytkownicy
| Kto | Czego szuka | Ile ma czasu |
|---|---|---|
| Rekruter / hiring manager | link do działającego demo, czytelne README | 2–5 min |
| Tech lead / inżynier oceniający | architektura, jakość kodu, testy, decyzje | 20–60 min |
| Potencjalny klient fabryki | „czy mój sklep może tak wyglądać i działać” | 5–10 min |
| Deweloper z GitHuba | sklonować i uruchomić | < 5 min |

## Zakres
| Sklep (nazwa robocza*) | Preset `atelier` | Rynki | Waluty | Wyróżnik |
|---|---|---|---|---|
| **Voltaic Supply** — elektronika | `circuit-spec` | US + EU | USD, EUR | compliance US i UE obok siebie (FCC/Prop 65 ↔ CE/GPSR/etykieta energetyczna/ładowarka USB-C), porównywarka specyfikacji, akcesoria dobrane po kompatybilności |
| **Maison Aurel** — biżuteria | `lumen-editorial` | US | USD | redakcyjny lookbook z dostępnymi hotspotami, ujawnienia FTC Jewelry Guides (próba, lab-grown), „Complete the set”, przewodnik rozmiarów |
| **Greenfold Market** — żywność | `harvest-fresh` | US | USD | filtry „free from” (9 głównych alergenów US), tabela wartości odżywczych jako tekst, okna dostawy produktów świeżych, warianty wagowe, „Buy again” |

\* Nazwy marek są fikcyjne. Przed publikacją trzeba sprawdzić, czy nie kolidują z istniejącymi znakami towarowymi (USPTO, EUIPO). Szczegółowe briefy: `docs/showcase/shop-briefs.md`.

Elementy wspólne dla trzech repo:

| Element | Opis |
|---|---|
| Manifest | `fixtures/manifests/showcase-{electronics,jewelry,grocery}.yaml` → `ecomm generate` |
| Backend | osobny Shopify development store na sklep, Storefront API (front) + Admin API (import, joby) |
| Checkout | przekierowanie do `checkoutUrl` Shopify (FR-009-01); płatności Shopify Payments w trybie testowym; podatki Shopify Tax |
| Demo | hosting statyczno-SSR (do wyboru: Vercel / Netlify / Cloudflare), adres `<slug>.<domena-demo>` |
| CI | `ecomm verify`, typecheck, unit, e2e Playwright, axe, Lighthouse CI, gitleaks, `compliance-check` |
| Dokumenty w repo | `README.md` (standard poniżej), `docs/` sklepu z generatora, `docs/accessibility/` (ACR, deklaracja), `docs/compliance/` (macierz) |

## Wymagania funkcjonalne
| Id | Wymaganie |
|---|---|
| FR-012-01 | Każde repo powstaje przez `ecomm generate` z manifestu showcase. CI uruchamia `ecomm verify` (diff = 0) i publikuje badge z wynikiem. |
| FR-012-02 | Tryb **mock** (domyślny): `pnpm i && pnpm dev` uruchamia sklep bez sieci i bez tokenów na katalogu testowym presetu. Tryb **live**: po ustawieniu `SHOPIFY_STORE_DOMAIN` i `SHOPIFY_STOREFRONT_TOKEN` w `.env` sklep czyta dev store. Przełączanie wyłącznie przez env, bez zmian w kodzie. |
| FR-012-03 | Rynek i język: `en-US`, ceny w USD przez `Intl`, ceny w USA netto z dopiskiem o podatku liczonym przy checkoutcie. Elektronika ma dodatkowo rynek UE (EUR, ceny brutto, Omnibus) przełączany selektorem rynku (Shopify Markets, `@inContext(country:)`). |
| FR-012-04 | Pełna ścieżka zakupowa w trybie live: listing → filtry → produkt → koszyk → przekierowanie do checkoutu Shopify → zamówienie testowe. Test e2e w CI dla każdego sklepu. |
| FR-012-05 | Rekomendacje według PRD-013: na karcie produktu co najmniej dwa widżety z różnych źródeł, w koszyku co najmniej jeden. |
| FR-012-06 | Zgodność z przepisami według PRD-014: każdy produkt przechodzi `compliance-check` dla profili swojego rynku, a karta produktu pokazuje wymagane sekcje. |
| FR-012-07 | Dostępność według PRD-015: bramka CI zielona, raport ACR i deklaracja dostępności w repo i w stopce sklepu. |
| FR-012-08 | Baner „Demo store — synthetic data, no real orders” na każdej stronie demo (ADR-011). Nie da się go wyłączyć w trybie live na dev store. |
| FR-012-09 | README każdego repo ma stały układ: (1) jedno zdanie + link do demo + GIF ścieżki zakupowej, (2) badge'e: verify, CI, Lighthouse, axe, licencja, (3) „Quick start” w trybie mock w ≤ 3 komendach, (4) diagram architektury, (5) „How this repo was generated” z fragmentem manifestu, (6) macierz zgodności, (7) dostępność: wynik i link do ACR, (8) decyzje: linki do ADR, (9) ograniczenia i to, co jest po stronie Shopify. |
| FR-012-10 | Zdjęcia produktów: własne lub na licencji pozwalającej na publiczne repo. Opcja preferowana to rendery fikcyjnych produktów z Blendera, bez prawdziwych marek i logotypów. Każde zdjęcie ma `alt` (wymóg importu). Licencje opisuje `docs/assets-licenses.md`. |
| FR-012-11 | Brak sekretów w historii git: gitleaks w CI i jako pre-commit. `.env.example` zawiera wyłącznie nazwy zmiennych. |
| FR-012-12 | Publikacja przez `ecomm publish --github <owner> --public` (rozszerzenie FR-007-03). Każde repo wymaga osobnego potwierdzenia, a polecenie odmawia, gdy repo już istnieje. |

## Wymagania niefunkcjonalne
| Id | Wymaganie |
|---|---|
| NFR-012-01 | Lighthouse mobile (lab, dane demo) na stronie głównej, listingu i produkcie: Performance ≥ 95, Accessibility = 100, Best Practices = 100, SEO = 100. Bramka w Lighthouse CI. |
| NFR-012-02 | Core Web Vitals (lab, mobile) na produkcie: LCP < 2,0 s, CLS < 0,05, INP < 200 ms. Ostrzej niż NFR-011-01, bo to wizytówka. |
| NFR-012-03 | JS strony produktu < 120 kB gzip. |
| NFR-012-04 | Czas od `git clone` do działającego sklepu w trybie mock < 5 min na czystej maszynie z Node 22 i pnpm (pomiar w CI: job `quickstart`). |
| NFR-012-05 | Pokrycie testami: kontrakt `CommerceClient` dla Shopify 100% metod; e2e: ścieżka zakupowa, selektor rynku (elektronika), rekomendacje, sekcje compliance. |
| NFR-012-06 | Zero błędów w konsoli przeglądarki na ścieżce zakupowej (asercja w e2e). |

## Kryteria akceptacji
- Trzy fixture'y `fixtures/manifests/showcase-*.yaml` generują repa, a `ecomm verify` daje diff = 0 (golden snapshots w `fixtures/snapshots/showcase-*`).
- Dla każdego sklepu na dev store: e2e przechodzi do zamówienia testowego, `compliance-check` nie zgłasza błędów `block`, axe daje 0 naruszeń serious/critical, Lighthouse spełnia NFR-012-01.
- `showcase-electronics`: ten sam produkt pokazuje sekcję US (FCC, Prop 65, gwarancja) dla rynku US i sekcję UE (producent/GPSR, CE, etykieta energetyczna, piktogram ładowarki) dla rynku UE.
- README każdego repo spełnia FR-012-09 (checklista w PR publikacji).

## Poza zakresem
- Prawdziwa sprzedaż, domeny produkcyjne, prawdziwe płatności.
- Własny checkout (checkout zostaje po stronie Shopify).
- Polskie moduły (InPost, PayU, P24, NIP). Działają w innych sklepach fabryki, nie w showcase.
- Aplikacje z Shopify App Store. Showcase pokazuje to, co da się zrobić kodem i danymi.

## Zależności
PRD-009 (adapter Shopify), PRD-011 (storefront), PRD-013, PRD-014, PRD-015, PRD-007 (publish), ADR-009–012. Trzy dev store'y założone ręcznie z konta Partnera: tokeny Admin i Storefront w `.env`, nigdy w czacie ani w repo.

## Otwarte
| # | Pytanie | Rekomendacja |
|---|---|---|
| O-1 | Właściciel repo: konto prywatne czy organizacja? | konto prywatne (rekrutacja dotyczy osoby) |
| O-2 | Czy publikujemy zvendorowany `shop-workspace` (ADR-008), czyli część kodu fabryki? | tak, w wersji z okrojonym rejestrem: pokazuje inżynierię, a reguły rekomendera zostają w fabryce |
| O-3 | Hosting demo | Vercel (SSR React Router v7 bez konfiguracji) |
| O-4 | Czy checkout na dev store chronionym hasłem działa z zewnątrz? | spike na pierwszym sklepie; plan B: demo kończy się na koszyku, nagranie checkoutu w README |
| O-5 | Interpretacja „rynek US + normy UE”: elektronika na dwóch rynkach, pozostałe tylko US | potwierdzić z użytkownikiem |
| O-6 | Zdjęcia: rendery z Blendera czy stock CC0? | rendery: brak problemów z markami i licencją, spójny styl |
| O-7 | Kontrola nazw marek w USPTO/EUIPO | przed publikacją |
