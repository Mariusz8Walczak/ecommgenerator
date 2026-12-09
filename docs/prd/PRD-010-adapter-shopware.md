# PRD-010 — Adapter Shopware 6

## Cel
Backend Shopware 6 uruchamiany lokalnie w Dockerze, skonfigurowany z manifestu, z naszym storefrontem React podłączonym przez Store API (ADR-006, ADR-007).

## Zakres repo sklepu
`backend/` (Shopware 6 w Dockerze, przypięta wersja, composer.lock), `backend/custom/plugins/<Slug>Setup/` (plugin z migracjami ustawień — opcjonalnie), `scripts/provision.sh` (bin/console: sales channel typu headless, języki, waluty, kraje, podatki, metody dostawy/płatności, klucz dostępu Store API), `scripts/import-products.*` (Admin API, sync po `productNumber`), `storefront/` (wspólny, PRD-011) z klientem `commerce-clients/shopware`.

## Wymagania funkcjonalne
| Id | Wymaganie |
|---|---|
| FR-010-01 | `docker compose up` + `scripts/provision.sh` ⇒ Shopware z kanałem sprzedaży headless i kluczem Store API zapisanym do `.env` storefrontu (lokalnie). |
| FR-010-02 | Języki, waluty, kraje, reguły podatkowe z `market` i `catalog.pricing`. |
| FR-010-03 | B2B: grupy klientów i ceny zależne od reguł (Rule Builder / advanced prices), jeśli `market.segments` zawiera `b2b`. |
| FR-010-04 | Moduły → pluginy Shopware z rejestru (wersje przypięte, źródło: Store/composer); brak pluginu ⇒ pozycja ryzyka w briefie. |
| FR-010-05 | Import idempotentny po `productNumber`; warianty jako właściwości/konfigurator Shopware. |
| FR-010-06 | Klient `CommerceClient` dla Store API (kontekst przez `sw-context-token`, koszyk i checkout po stronie Shopware). |
| FR-010-07 | Skille sklepu: `shop-shopware-ops`, `shop-data-migration`, `shop-launch`. |

## Kryteria akceptacji
Fixture `b2b-shopware`: lokalnie storefront `atelier` z produktami, koszyk i checkout do płatności testowej.

## Ryzyka
- Część funkcji B2B w płatnych planach Shopware — brief wypisuje koszty, reguły rekomendera to uwzględniają.
- Waga stosu (RAM) przy lokalnym uruchomieniu — wymagania sprzętowe w README sklepu.

## Zależności
PRD-006 (wzorzec adaptera), PRD-011.
