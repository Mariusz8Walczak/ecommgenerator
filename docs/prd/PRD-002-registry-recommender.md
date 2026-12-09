# PRD-002 — Rejestr i rekomender

## Cel
Dane o platformach, szablonach i modułach w jednym miejscu, plus powtarzalna, uzasadniona rekomendacja platformy i szablonu.

## Zakres
- `registry/platforms/*.yaml` — możliwości, model kosztów, ograniczenia, poziom automatyzacji.
- `registry/templates/*.yaml` — szablony per platforma.
- `registry/modules/<id>/module.yaml` + `docs/` — moduły funkcji sklepu z implementacją per platforma i fragmentami dokumentów.
- `registry/rules/*.yaml` — reguły punktacji.
- `packages/registry` (loader + walidacja), `packages/recommender`.

## Wymagania funkcjonalne
| Id | Wymaganie |
|---|---|
| FR-002-01 | Platforma: `id`, `name`, `hosting` (self/saas), `license`, `costModel`, `automationLevel` (full/high/partial), `strengths[]`, `limits[]`. |
| FR-002-02 | Szablon: `id`, `name`, `version`, `pageTypes[]`, `presets[{id, niches[], requiredCapabilities[], referenceDemos[]}]`. Niezależny od platformy (ADR-006). |
| FR-002-03 | Moduł: `id` (np. `payment.przelewy24`), `category`, `label`, `implementations: { woocommerce: {plugin, version}, shopify: {app}, medusa: {package}, shopware: {plugin} | null }, `storefront` (komponent/kroki checkoutu headless, jeśli moduł wpływa na front)`, `configKeys[]` (secretRef), fragmenty: `docs/brief.md`, `docs/prd.md`, `docs/tasks.yaml`, `docs/checklist.md`. |
| FR-002-04 | Walidacja rejestru w CI: brak osieroconych referencji, każdy moduł ma fragmenty, wersje są przypięte. |
| FR-002-05 | Reguła: `id`, `when` (warunki AND/OR na ścieżkach manifestu), `effect` (`score: {platform: n}` / `exclude: [platform]`), `reason` (PL). |
| FR-002-06 | `recommendPlatform(m)` → ranking `{id, score, excludedBy?, matchedRules[]}`; deterministyczny remis po id. |
| FR-002-07 | `recommendTemplate(m, platform)` → ranking szablonów z regułami niszy, liczby SKU, wymaganych modułów i typów stron. |
| FR-002-08 | Wymagany moduł bez implementacji na platformie ⇒ `exclude` z powodem „brak modułu X”. |
| FR-002-09 | CLI `ecomm recommend` i wizard pokazują ranking z powodami. |

## Startowa zawartość rejestru (v1)
- Platformy: woocommerce, medusa, shopify, shopware.
- Moduły PL: Przelewy24, PayU, BLIK (przez P24/PayU), przelew, pobranie, InPost Paczkomaty, InPost Kurier, DPD, odbiór osobisty, Fakturownia, Omnibus, Consent Mode, GA4/GTM, Google Merchant, newsletter, B2B ceny per grupa, wielojęzyczność.
- Szablony: `atelier` (React, ADR-006) z presetami wg `docs/reference/woodmart-demos.md`.

## Przykładowe reguły
- `catalog.skuCount in [>50k]` → medusa +2, shopware +2, woocommerce −2.
- `platform.constraints contains stay-on-wordpress` → exclude shopify, medusa, shopware.
- `market.countries` zawiera DE/AT/CH lub ≥ 3 języki → shopware +2.
- `market.segments contains b2b` and `pricing.perCustomer` → medusa +2, woocommerce +1 (z modułem B2B), shopify −1 (Plus wymagany).
- `currentSite.platform == woocommerce` and `migrate` szerokie → woocommerce +2 (najtańsza migracja).

## Kryteria akceptacji
- Dla 3 fixture'ów rekomendacja zgodna z oczekiwaniem zapisanym w fixture (`expect.platform`).
- Każda pozycja rankingu ma ≥ 1 regułę z powodem.

## Zależności
PRD-001, ADR-005.
