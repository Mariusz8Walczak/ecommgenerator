# PRD-011 — Storefront React i szablony (wzorowane na UX WoodMart)

## Cel
Jeden storefront w czystym React, z wymiennymi szablonami i presetami, który działa na każdej platformie z rejestru przez wspólny `CommerceClient`. Szablony dają jakość i wzorce UX motywu WoodMart, ale są naszym własnym kodem (ADR-006).

## Użytkownicy
- Klient końcowy sklepu (kupujący).
- Zespół rozwijający sklep (podmienia komponenty przez `overrides/`).
- Generator (wkopiowuje szablon + tokeny + konfigurację).

## Zakres
| Element | Ścieżka w fabryce | W repo sklepu |
|---|---|---|
| Typy domeny, `CommerceClient`, `capabilities` | `packages/storefront-kit` | `storefront/src/kit/` (generated) |
| Klienci platform | `packages/commerce-clients/<platform>` | `storefront/src/commerce/` (generated, tylko wybrana platforma) |
| Szablony | `templates/<id>/` | `storefront/src/template/` (generated) |
| Powłoka (React Router v7, SSR) | `starters/storefront/` | `storefront/` (część generated, część user) |
| Tokeny marki | z manifestu | `storefront/src/tokens.css` (generated) |
| Nadpisania | — | `storefront/src/overrides/` (user) |

## Interfejs `CommerceClient` (v1)
`listCategories`, `getCategory(slug)`, `listProducts(query: {category?, filters?, sort?, page?, search?})`, `getProduct(slug)`, `getFacets(query)`, `getCart`, `addToCart`, `updateLine`, `removeLine`, `applyCoupon`, `getShippingMethods`, `setShipping`, `getPaymentMethods`, `startCheckout` (zwraca: redirect do bramki/checkoutu platformy albo dalszy krok w naszym checkoucie), `login`, `register`, `getCustomer`, `listOrders`, `getPage(slug)`, `listPosts`; opcjonalnie wg `capabilities`: `wishlist*`, `compare*`, `reviews*`, `b2bPrices`.

## Inwentarz komponentów (wzorce UX — co szablon musi umieć)
| Obszar | Komponenty |
|---|---|
| Nagłówek | 3 warianty układu (logo środek / lewo / z paskiem kategorii), sticky, mega menu z obrazkami, wyszukiwarka z podpowiedziami produktów, ikony konta/listy życzeń/koszyka z licznikami, pasek promocji |
| Mobile | dolny pasek nawigacji, menu off-canvas, filtry w szufladzie |
| Strona główna | sekcje składane z presetu: hero/slider, kafle kategorii, karuzela produktów, baner promocji z odliczaniem, marki, lookbook z punktami produktów, opinie, wpisy bloga, newsletter, USP (dostawa/zwroty) |
| Listing | siatka 2–5 kolumn, karta produktu (drugie zdjęcie na hover, próbki wariantów, etykiety: nowość/promocja/−%), filtry z liczbą wyników bez przeładowania, sortowanie, „pokaż więcej”/paginacja, szybki podgląd |
| Produkt | galeria z zoomem i miniaturami, próbki kolorów/obrazkowe, tabela rozmiarów, przyklejony „Dodaj do koszyka”, stan i czas realizacji, cena z informacją Omnibus, zakładki opis/specyfikacja/opinie, produkty powiązane i „kup razem”, udostępnianie |
| Koszyk i checkout | wysuwany mini-koszyk, pasek „do darmowej dostawy brakuje X”, strona koszyka, checkout jednostronicowy (dane, dostawa z wyborem paczkomatu, płatność, zgody), strona podziękowania |
| Konto | logowanie/rejestracja, zamówienia, adresy, lista życzeń, porównywarka |
| Treści | blog, strona CMS, FAQ, kontakt, 404 |
| Prawo | baner zgód (Consent Mode v2), linki prawne w stopce, Omnibus |

## Presety (start)
Szablon `atelier` (pierwszy, bazowy). Presety nazywamy rodziną + wariantem (katalogi: `docs/reference/woodmart-demos.md`, `docs/reference/wokiee-demos.md`). Start: `hearth-classic` (meble/wnętrza — **zaimplementowany**), `thread-campaign` (moda), `lumen-editorial` (biżuteria/premium), `circuit-spec` (elektronika), `harvest-fresh` (żywność), `press-juice` (soki tłoczone). **Zaimplementowane (2026-12-08):** hearth-classic, press-juice, thread-campaign, lumen-editorial, circuit-spec, harvest-fresh — każdy z własnym katalogiem testowym. Branże z ograniczeniami prawnymi (alkohol, tytoń/fajki wodne, CBD) są poza zakresem (decyzja 2026-12-08). Preset = tokeny domyślne + kompozycja strony głównej + warianty nagłówka i karty produktu. Kolejne szablony dodajemy po pilocie.

## Wymagania funkcjonalne
| Id | Wymaganie |
|---|---|
| FR-011-01 | Komponenty szablonu importują wyłącznie `storefront-kit` i React; brak importów z klientów platform (reguła lint). |
| FR-011-02 | Każdy klient platformy przechodzi ten sam zestaw testów kontraktowych `CommerceClient` (fixture'y odpowiedzi API, bez sieci). |
| FR-011-03 | Funkcje spoza `capabilities` platformy są ukryte w UI (np. brak porównywarki), nigdy nie rzucają błędu. |
| FR-011-04 | Tokeny marki (`brand.colors`, `brand.fonts`, logo) → `tokens.css`; zmiana tokenów zmienia wygląd bez zmian w komponentach. |
| FR-011-05 | Preset wybierany w manifeście (`template.choice`, `template.preset`); kompozycja strony głównej jako dane (`home.json`, `owner: user` po wygenerowaniu). |
| FR-011-06 | Podmiana komponentu przez `overrides/components.ts` bez edycji `src/template/`. |
| FR-011-07 | SSR dla stron katalogu, produktu i treści; koszyk i konto po stronie klienta. |
| FR-011-08 | i18n: teksty UI w plikach tłumaczeń; języki z `market.languages`; ceny przez `Intl` z walutą z manifestu. |
| FR-011-09 | Checkout headless dla modułów PL: wybór paczkomatu InPost (widget), płatność przez przekierowanie do bramki (P24/PayU) lub `startCheckout` platformy — strategia per platforma udokumentowana w kliencie. |
| FR-011-10 | Dane strukturalne (JSON-LD Product, BreadcrumbList, Organization), mapa witryny, kanoniczne URL-e. |

## Wymagania niefunkcjonalne
| Id | Wymaganie |
|---|---|
| NFR-011-01 | Core Web Vitals na stronie produktu (lab, mobile): LCP < 2,5 s, CLS < 0,1, INP < 200 ms. |
| NFR-011-02 | WCAG 2.2 AA dla wszystkich komponentów (nawigacja klawiaturą, focus, kontrast z tokenów — walidowany przy generowaniu). |
| NFR-011-03 | JS strony produktu < 150 kB gzip (bez obrazów). |
| NFR-011-04 | Zero kodu, grafik, tekstów i nazw skopiowanych z WoodMart (ADR-006). Obrazy dem: własne lub z licencją wolną (placeholdery). |

## Kryteria akceptacji
- Ten sam szablon `atelier/hearth-classic` działa na Woo i Medusa z danymi fixture: listing, filtry, produkt, koszyk, checkout do bramki testowej.
- Kontrakt `CommerceClient` zielony dla Woo i Medusa (Shopify/Shopware w swoich fazach).
- Lighthouse mobile ≥ 90 Performance / 100 Accessibility na stronie produktu z danymi fixture.

## Poza zakresem v1
Page builder w przeglądarce (kompozycja strony głównej to plik danych). Wiele szablonów — v1 ma jeden szablon z trzema presetami.

## Zależności
ADR-006, PRD-001 (pola `template.preset`, `brand`), PRD-003 (vendoring plików), adaptery platform.

## Otwarte
- Czy powłoka ma być React Router v7 (rekomendacja), czy wolisz Next.js? Komponenty są czystym Reactem w obu przypadkach.
