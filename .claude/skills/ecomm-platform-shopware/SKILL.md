---
name: ecomm-platform-shopware
description: Platform knowledge for Shopware 6 as a headless backend - Docker setup, bin/console provisioning, headless sales channel and Store API access key, sw-context-token cart/checkout, languages/currencies/tax rules, Rule Builder and advanced prices for B2B, plugins via composer, product sync by productNumber. Use when working on the Shopware adapter, its CommerceClient, or a Shopware-based shop.
---

# Shopware 6 (headless)

Wybrany zamiast Salesforce (ADR-007). Front zawsze nasz (ADR-006) — storefront Twig Shopware nie jest używany.

## Stos w repo sklepu
- `backend/`: Shopware 6 w Dockerze (obraz z przypiętą wersją), MySQL/MariaDB, Redis opcjonalnie, `composer.lock`.
- Wymagania RAM wyższe niż Woo/Medusa — wpisz do README sklepu.

## Provisioning (idempotentny)
1. Instalacja systemu (`bin/console system:install` przy pustej bazie), admin z `.env`.
2. Języki, waluty, kraje, reguły podatkowe z manifestu.
3. **Sales channel typu Headless** (Store API) + domena storefrontu; access key zapisany do `.env` storefrontu lokalnie.
4. Metody dostawy i płatności z modułów; pluginy przez composer (wersje z rejestru), `plugin:refresh/install/activate`.
5. B2B: grupy klientów, ceny zaawansowane (advanced prices) oparte na regułach Rule Builder.
6. Cache clear + indeksacja.

## Klient `CommerceClient`
- Nagłówki: `sw-access-key`, `sw-context-token` (kontekst koszyka/klienta, trzymany w ciasteczku storefrontu).
- Katalog: `product-listing`/`search` z kryteriami (filtry, sortowanie, agregacje → facets).
- Koszyk i checkout po stronie Shopware (`checkout/cart`, `checkout/order`), płatność przez `handle-payment` → redirect do bramki.
- `capabilities`: wishlist (natywnie), reviews (natywnie), compare (brak natywnie → ukryte), b2bPrices (tak).

## Pułapki
- Wersje Shopware i pluginów zmieniają API — każda wersja w rejestrze zweryfikowana w changelogu.
- Część funkcji B2B jest w płatnych planach — brief musi pokazać koszt.
- Indeksacja po imporcie dużych katalogów trwa — import w batchach, z message queue.
