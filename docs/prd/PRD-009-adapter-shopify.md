# PRD-009 — Adapter Shopify

## Cel
Shopify jako backend (produkty, płatności, checkout) + wspólny storefront React (PRD-011) przez Storefront API. Bez motywu Liquid.

## Zakres repo sklepu
`storefront/` (PRD-011) z `commerce-clients/shopify` (Storefront API, GraphQL), `scripts/import-products.ts` (Admin GraphQL API, `secretRef`), `config/shopify.json` (rynki, waluty, wysyłki jako dane), `docs/05-launch-checklist.md` z listą aplikacji do ręcznej instalacji.

## Wymagania funkcjonalne
| Id | Wymaganie |
|---|---|
| FR-009-01 | Klient `commerce-clients/shopify`: katalog, wyszukiwanie, koszyk przez Storefront API; checkout = przekierowanie do `checkoutUrl` Shopify (nasz checkout nie zastępuje Shopify). |
| FR-009-02 | Moduły mapowane na aplikacje Shopify; aplikacje nie dają się zainstalować skryptem ⇒ checklista instalacji z linkami. |
| FR-009-03 | Import produktów i kolekcji przez Admin API; idempotentny po `handle`. |
| FR-009-04 | Ostrzeżenia z reguł: funkcje wymagające planu Plus (natywne B2B, rozszerzenia checkoutu) w briefie. |
| FR-009-05 | `capabilities` klienta: wishlist/compare przez metafields albo wyłączone — decyzja udokumentowana. |
| FR-009-06 | Skille sklepu: `shop-shopify-ops`, `shop-storefront`, `shop-data-migration`, `shop-launch`. |

## Kryteria akceptacji
Fixture `shopify-basic` na development store: storefront `atelier` z zaimportowanymi produktami, koszyk przechodzi do checkoutu Shopify.

## Zależności
PRD-006, PRD-011, dostęp do sklepu deweloperskiego.
