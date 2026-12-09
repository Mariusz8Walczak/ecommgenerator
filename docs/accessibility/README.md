# Dostępność — szablony dokumentów sklepu (PRD-015, ADR-012)

| Plik | Co to jest | Kto i kiedy |
|---|---|---|
| `protocol.md` | Ręczny protokół testu (czytniki ekranu, klawiatura, 400%, `forced-colors`) | QA przed każdym wydaniem minor sklepu |
| `acr.md` | Szkielet raportu ACR (VPAT 2.5 INT: WCAG 2.2, Section 508, EN 301 549) | po protokole, przy wydaniu minor |
| `statement.md` | Treść strony „Accessibility” / „Dostępność” (en + pl) | wbudowana w szablon `atelier` |

## Deklaracja dostępności w sklepie (FR-015-16)

Strona jest wbudowana w szablon: komponent `AccessibilityPage` (`templates/atelier/src/pages/AccessibilityPage.tsx`),
adres `urls.page(urls.pages.accessibility)` — `/pages/accessibility` (en) i `/strona/dostepnosc` (pl), link „Accessibility” /
„Dostępność” w kolumnie „Help” / „Pomoc” stopki. Teksty są w katalogach `i18n` (klucze `a11y.*`), więc preset lub sklep
może je nadpisać przez `messages`. Strona platformy o tym samym slugu (np. strona CMS w Shopify) ma pierwszeństwo.

Treść zależy od danych sklepu:
- kontakt do zgłoszeń: `shop.contactEmail` / `shop.contactPhone` (z manifestu); bez nich link do strony kontaktowej;
- ograniczenie „checkout i konta obsługuje platforma” pokazuje się tylko przy `capabilities.checkout === "hosted"`;
- sekcja „Europejski akt o dostępności” (EAA, załącznik V) i organ nadzoru pokazują się dla sklepów z regionem UE/EOG w locale.

## Testy automatyczne

`starters/storefront/tests/e2e/` (Playwright + axe-core): `pnpm --filter <storefront> test:a11y` (tylko skany axe) i
`test:e2e` (całość: skany, ścieżka klawiaturowa do checkoutu, dialogi, focus nie zasłonięty, reflow 320 px).
W fabryce trzy sklepy pokazowe: `pnpm storefront:e2e:showcase`.

## Do zrobienia (poza tym zadaniem)

Generator nie kopiuje jeszcze tych szablonów do repo sklepu ani plików `*.spec.ts` (filtr testów w `listFiles`).
Podpięcie wymaga wpisów w `plan.ts` / `docs-gen` i podbicia wersji generatora (zmiana outputu).
