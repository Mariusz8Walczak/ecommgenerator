# ADR-006 — Szablony jako headless storefront w czystym React, wspólne dla wszystkich platform

- **Status:** accepted (decyzja użytkownika 2026-12-08, Q2)
- **Data:** 2026-12-08

## Kontekst
Szablony mają się wzorować na **WoodMart** (motyw WooCommerce z ThemeForest), ale być napisane w czystym React. Skoro front i tak nie jest motywem WordPressa, nie ma powodu, by był związany z jedną platformą.

## Decyzja
1. **Jeden front dla wszystkich platform.** Platforma (WooCommerce, Medusa, Shopify, Shopware) to backend. Front to nasz storefront React, który rozmawia z backendem przez wspólny interfejs `CommerceClient`.
2. **Warstwy:**
   - `packages/storefront-kit` — typy domeny (Product, Variant, Category, Cart, Customer, Order…), interfejs `CommerceClient`, flagi możliwości (`capabilities`: wishlist, compare, b2bPricing, reviews…).
   - `packages/commerce-clients/<platform>` — implementacje: WooCommerce Store API + REST, Medusa Store API, Shopify Storefront API, Shopware Store API.
   - `templates/<id>/` — szablon: komponenty React, układy stron, presety (tokeny + kompozycja strony głównej). Szablon zna tylko `storefront-kit`, nigdy konkretnej platformy.
   - `starters/storefront/` — powłoka aplikacji (routing, SSR, data loading).
3. **Powłoka: React Router v7 (tryb framework, SSR, Vite).** Szablony i komponenty to czysty React bez zależności od frameworka. Powłoka daje tylko SSR i routing, bo sklep bez renderowania po stronie serwera traci SEO i Core Web Vitals. (Shopify Hydrogen też stoi na React Router, więc ta sama powłoka pasuje do Shopify.)
4. **Style:** CSS Modules + CSS custom properties jako tokeny marki. Brak runtime CSS-in-JS. Tokeny z `brand` w manifeście trafiają do jednego, generowanego pliku `tokens.css`.
5. **Repo sklepu nie zależy od fabryki w runtime (ADR-001).** Kod szablonu i klienta platformy jest **wkopiowywany** (vendoring) do repo sklepu w wersji z locka:
   - `storefront/src/template/` — `owner: generated` (aktualizowany przez `ecomm upgrade`),
   - `storefront/src/overrides/` — `owner: user`. Mechanizm podmiany komponentów: mapa `components.ts` (np. własny `ProductCard` zastępuje szablonowy bez edycji plików generowanych).

## Granica wzorowania się na WoodMart
WoodMart to produkt licencjonowany (ThemeForest). Wzorujemy się na **wzorcach UX i układach** (np. warianty nagłówka, mega menu, siatka produktów ze zdjęciem na hover, szybki podgląd, filtry AJAX, wysuwany koszyk, przyklejony przycisk „dodaj do koszyka”, próbki kolorów, przewodnik rozmiarów). **Nie** kopiujemy kodu (PHP/JS/CSS), grafik, ikon, zdjęć z dem, tekstów dem ani nazwy. Komponenty piszemy od zera, a nazwy szablonów są własne. Licencji WoodMart nie potrzebujemy, bo nie używamy motywu.

## Konsekwencje
- Adaptery platform odpowiadają za backend (provisioning, dane, moduły) i za klienta `CommerceClient`. Front jest jeden.
- Funkcja, której platforma nie wspiera (`capabilities`), jest w szablonie ukryta, a nie zepsuta. Rekomender bierze to pod uwagę.
- Moduły płatności i dostaw muszą działać w checkoucie headless (np. InPost: widget wyboru paczkomatu w React, płatność: przekierowanie do bramki lub checkout platformy). To główne ryzyko techniczne → spike w fazie 3b.
- Rekomendacja szablonu nie filtruje już po platformie, tylko po niszy, typach stron i wymaganych możliwościach.
