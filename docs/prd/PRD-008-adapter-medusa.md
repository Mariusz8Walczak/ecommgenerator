# PRD-008 — Adapter Medusa

## Cel
Backend Medusa v2 (z panelem admina) + wspólny storefront React (PRD-011), uruchamiane lokalnie jedną komendą.

## Zakres repo sklepu
`backend/` (Medusa, `medusa-config.ts` z modułów), `infra/docker-compose.yml` (Postgres, Redis), `backend/scripts/seed.ts` (regiony, kanały sprzedaży, waluty, produkty z próbki), `storefront/` (PRD-011) z `commerce-clients/medusa`, pnpm workspace z lockfile.

## Wymagania funkcjonalne
| Id | Wymaganie |
|---|---|
| FR-008-01 | Regiony/waluty/kraje/podatki z `market` i `catalog.pricing`. |
| FR-008-02 | Moduły płatności/dostaw z rejestru (Przelewy24/PayU jako payment provider — gotowy pakiet albo szkielet providera z TODO, jeśli brak stabilnego pakietu). |
| FR-008-03 | B2B: grupy klientów + price lists, jeśli `market.segments` zawiera `b2b`. |
| FR-008-04 | Klient `commerce-clients/medusa` przez Store API (publishable key z provisioningu). Storefront Next.js Medusy **nie** jest używany. |
| FR-008-05 | Seed idempotentny. |
| FR-008-06 | Skille sklepu: `shop-medusa-ops`, `shop-storefront`, `shop-data-migration`, `shop-launch`. |

## Kryteria akceptacji
Fixture `b2b-medusa`: `docker compose up` ⇒ storefront `atelier` z produktami, checkout do kroku płatności w trybie testowym; ten sam szablon co na Woo.

## Ryzyka
Dojrzałość pakietów płatności PL dla Medusa v2 — rejestr oznacza moduł jako `maturity: scaffold`, a brief wypisuje to jako ryzyko.

## Zależności
PRD-006 (wzorzec adaptera), PRD-011.
