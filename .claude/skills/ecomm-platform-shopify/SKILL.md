---
name: ecomm-platform-shopify
description: Platform knowledge for generating Shopify shops - Shopify as headless backend for our React storefront via Storefront API, checkout redirect, Admin GraphQL API product import, markets and currencies, apps that cannot be installed by script, Plus-only features. Use when working on the Shopify adapter, starters/shopify, or a Shopify-based shop.
---

# Shopify

## Co da się zautomatyzować, a co nie
| Obszar | Automatycznie | Ręcznie (checklista w briefie) |
|---|---|---|
| Front | nasz storefront React przez Storefront API (ADR-006) | ustawienie headless channel / tokenu Storefront API |
| Checkout | przekierowanie do `checkoutUrl` Shopify | wygląd checkoutu w panelu |
| Produkty, kolekcje, metapola | Admin GraphQL API (token aplikacji custom, `secretRef`) | — |
| Rynki, waluty, języki | częściowo przez API | weryfikacja w panelu |
| Płatności | — | Shopify Payments / bramki PL w panelu |
| Aplikacje (InPost, faktury, opinie…) | — | instalacja z App Store, link w checkliście |
| Domena | — | panel |

## Repo sklepu
`storefront/` (PRD-011) z `commerce-clients/shopify` (Storefront API GraphQL), `scripts/import-products.ts` (Admin GraphQL API, idempotentny po `handle`), `config/shopify.json` (rynki, waluty, wysyłki jako dane). Bez motywu Liquid.

## Ograniczenia, które reguły rekomendera muszą znać
- Natywne B2B (firmy, cenniki per firma) i pełna rozszerzalność checkoutu — plan Plus. Reguła: `b2b + perCustomer` ⇒ Shopify −1 i ostrzeżenie o planie.
- Limity wariantów na produkt i opcji — sprawdź aktualne limity w dokumentacji Shopify, zanim obiecasz klientowi.
- Opłaty transakcyjne przy zewnętrznych bramkach — w briefie, sekcja kosztów.

## Pułapki
- Storefront API ma limity zapytań — cache SSR po stronie storefrontu.
- Import zdjęć przez URL — źródło musi być publicznie dostępne w czasie importu.
