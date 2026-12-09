---
name: ecomm-platform-medusa
description: Platform knowledge for generating Medusa v2 shops - backend with medusa-config modules, Postgres/Redis in Docker, shared React storefront via Store API, regions, sales channels, price lists and customer groups for B2B, payment/fulfillment providers, idempotent seeding. Use when working on the Medusa adapter, starters/medusa, or a Medusa-based shop.
---

# Medusa v2

## Stos w repo sklepu
- pnpm workspace: `backend` (Medusa), `storefront` (wspólny storefront React, PRD-011), lockfile w starterze.
- Docker Compose: Postgres + Redis (przypięte tagi). Backend i storefront uruchamiane lokalnie (`pnpm dev`) albo w kontenerach.
- Wersje Medusa przypięte dokładnie; przed podbiciem sprawdź changelog i notatki migracji (v2 zmienia się szybko).

## Mapowanie manifestu
| Manifest | Medusa |
|---|---|
| `market.countries`, `currencies` | Regiony (region = waluta + kraje + podatki) |
| kanały (sklep B2C, B2B, marketplace) | Sales Channels + publishable API keys |
| `catalog.categories` | Product Categories (drzewo) |
| `catalog.variants` | Product Options + Variants |
| ceny B2B / per grupa | Customer Groups + Price Lists |
| płatności | Payment Providers (moduł) |
| dostawy | Fulfillment Providers + Shipping Options |
| stany | Inventory + Stock Locations |

## Seed (`scripts/seed.ts`)
Idempotentny: szukaj po `handle`/kodzie, twórz brakujące. Kolejność: regiony → stock locations → shipping → sales channels → kategorie → produkty → price lists.

## Moduły PL
Płatności PL (Przelewy24, PayU) i InPost dla v2 — dojrzałość pakietów bywa różna. Jeśli brak stabilnego pakietu: adapter generuje **szkielet providera** (`maturity: scaffold`) z interfejsem i TODO, a brief pokazuje to jako ryzyko i zadanie. Zawsze weryfikuj aktualny stan pakietów na npm przed wpisem do rejestru.

## Storefront
Oficjalny storefront Next.js Medusy **nie** jest używany. Front = `atelier` przez `commerce-clients/medusa` (Store API, publishable key z seeda). `capabilities`: wishlist/compare zwykle przez własny moduł Medusy albo wyłączone.
