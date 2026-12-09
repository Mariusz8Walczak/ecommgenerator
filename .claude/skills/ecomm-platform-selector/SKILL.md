---
name: ecomm-platform-selector
description: Recommend and justify the e-commerce platform (WooCommerce, Medusa, Shopify, Shopware 6) and React template preset for a manifest using the rule-based recommender, and author or change recommendation rules in registry/rules. Use when choosing a platform or template, explaining why one was recommended, comparing platforms for a client, or editing scoring rules.
---

# Wybór platformy i szablonu

Rekomendacja = punktacja reguł z `registry/rules/*.yaml` (ADR-005). Nie wydajesz własnej opinii zamiast reguł. Jeśli uważasz, że reguły dają zły wynik — zmieniasz regułę (z testem), a nie wynik.

## Użycie
1. `pnpm ecomm recommend <manifest>` → ranking z punktami i `matchedRules`.
2. Przedstaw użytkownikowi top 2 w tabeli: platforma · punkty · reguły za · reguły przeciw · koszty (z `registry/platforms`) · poziom automatyzacji.
3. Po decyzji zapisz w manifeście `platform.choice`, `decidedBy`, `rationale` (id reguł). Tak samo dla szablonu.

## Heurystyki, które reguły mają odzwierciedlać (punkt wyjścia do pisania reguł)
| Sytuacja | Kierunek |
|---|---|
| Obecny sklep na WooCommerce, szeroka migracja, budżet S/M | WooCommerce (najtańsza migracja, te same dane) |
| Klient chce SaaS bez utrzymania serwera, B2C, < 5k SKU | Shopify |
| Nietypowa logika (konfigurator, B2B, wiele kanałów), chęć posiadania kodu, open-source | Medusa |
| B2B, wiele krajów/języków, rynek DACH, duży katalog, budżet M/L | Shopware 6 |
| Budżet S + mały katalog | Shopware −2 (koszt utrzymania) |
| `stay-on-wordpress` | wyklucz pozostałe |
| Wymagany moduł bez implementacji na platformie | wyklucz z powodem |

## Pisanie reguły
```yaml
- id: b2b-per-customer-pricing
  when:
    all:
      - { path: market.segments, op: contains, value: b2b }
      - { path: catalog.pricing.perCustomer, op: eq, value: true }
  effect:
    score: { medusa: 2, woocommerce: 1, shopify: -1 }
  reason: "Ceny indywidualne B2B: natywne w Medusa (price lists), we Woo wymagają wtyczki, w Shopify wymagają planu Plus."
```
Każda nowa reguła: test z minimalnym manifestem, który ją aktywuje, i jednym, który nie. Potem `ecomm-determinism-check` (zmiana reguły zmienia snapshoty ⇒ bump MINOR).

## Szablony
Presety `atelier` nie zależą od platformy (ADR-006). Filtr: `requiredCapabilities` vs `capabilities` platformy → reguły niszy (`catalog.categories`), `brand.tone`, `skuCount`, wymagane typy stron. Pokaż podgląd presetu i demo referencyjne z `docs/reference/woodmart-demos.md`.
