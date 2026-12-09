---
name: ecomm-storefront-templates
description: Build React storefront components, templates and presets (templates/atelier, packages/storefront-kit, packages/commerce-clients) - pure React components against the CommerceClient interface, capabilities, brand tokens, overrides, SSR shell on React Router v7, WCAG and Core Web Vitals budgets, and the rules for using WoodMart demos only as UX reference. Use for any storefront, component, preset, or CommerceClient work.
---

# Storefront React, szablony i presety

Specyfikacja: PRD-011, ADR-006. Katalog dem referencyjnych: `docs/reference/woodmart-demos.md`. Lab referencyjny: `D:/projekty/woodmart-lab`.

## Warstwy i zasady importów
| Warstwa | Może importować | Nie może |
|---|---|---|
| `templates/<id>/components` | React, `storefront-kit` | klientów platform, fetch, SDK platform |
| `packages/storefront-kit` | nic poza TS | React Router, platformy |
| `packages/commerce-clients/<p>` | `storefront-kit`, fetch | React, szablony |
| `starters/storefront` (powłoka) | wszystko powyżej | logiki biznesowej platform (idzie do klienta) |

Reguła lint pilnuje tej tabeli.

## Praca z referencją WoodMart (ADR-006)
1. Otwórz demo w labie (`woodmart-lab`) lub na stronie demo, zrób **inwentarz sekcji i zachowań** (co jest na stronie, jak reaguje: hover, sticky, off-canvas, filtry bez przeładowania).
2. Zapisz inwentarz słowami i szkicem struktury — nie kopiuj HTML/CSS/JS, grafik, ikon, zdjęć ani tekstów.
3. Zbuduj komponent od zera na tokenach. Wygląd ma wynikać z naszych tokenów, nie z pikselowego odwzorowania.
4. Preset nazywasz własną nazwą; demo trafia tylko do `referenceDemos`.

## Komponent — definicja gotowości
- Czysty React, props typowane z `storefront-kit`, bez stanu globalnego poza kontekstami powłoki (cart, customer, i18n).
- Style: CSS Modules + zmienne z `tokens.css`; brak wartości kolorów/fontów na sztywno.
- Stany: ładowanie (skeleton bez CLS), pusto, błąd.
- `capabilities`: komponent zależny od funkcji (wishlist, compare, reviews) renderuje `null`, gdy platforma jej nie ma.
- Dostępność: role/aria, focus widoczny, obsługa klawiatury (mega menu, szuflady, galeria), `prefers-reduced-motion`.
- i18n: teksty z kluczy tłumaczeń; ceny przez `Intl.NumberFormat` z walutą z kontekstu.
- Historia/przykład w katalogu komponentów (mock client) + test renderu.
- Budżety: brak wpływu na LCP (obrazy z `width/height`, `loading`, `fetchpriority` dla hero), JS strony produktu < 150 kB gzip.

## Preset — definicja gotowości
`home.json` (sekcje + dane przykładowe), domyślne tokeny, warianty nagłówka i karty, zrzut ekranu z mock clientem (desktop + mobile), Lighthouse mobile ≥ 90/100 na stronie produktu.

## Nadpisania w repo sklepu
Zespół sklepu nie edytuje `src/template/` (generated). Podmiana: `src/overrides/components.ts` mapuje nazwę komponentu na własną implementację. Jeśli kilka sklepów nadpisuje to samo — to sygnał, żeby poprawić komponent w fabryce.
