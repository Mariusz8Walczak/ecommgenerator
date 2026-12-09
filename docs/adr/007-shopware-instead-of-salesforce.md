# ADR-007 — Shopware 6 zamiast Salesforce Commerce Cloud

- **Status:** accepted (Q3: użytkownik poprosił o wybór innego systemu)
- **Data:** 2026-12-08

## Kontekst
Salesforce Commerce Cloud wymaga licencji enterprise, sandboxa i partnera. Nie da się go zautomatyzować ani uruchomić lokalnie. Czwarta platforma ma zająć slot „poważny sklep / mid-market / B2B”, ale w modelu, który generator obsłuży w pełni.

## Decyzja
Czwartą platformą jest **Shopware 6** (open-source, self-hosted, Docker), używany headless przez Store API.

## Rozważane opcje
| Opcja | Za | Przeciw |
|---|---|---|
| **Shopware 6** (wybrana) | silny w UE (DE/AT/PL), Store API stworzone pod headless, B2B, wiele kanałów sprzedaży i języków, Symfony (znany nam stack), uruchamialny lokalnie | cięższy niż Medusa; część funkcji B2B w płatnych planach |
| Sylius | Symfony, API Platform, czysty kod | mniejszy ekosystem wtyczek PL, więcej pracy przy modułach |
| Saleor | GraphQL, nowoczesny, headless-first | Python/Django (nowy stack), mniejsza obecność w PL |
| PrestaShop | bardzo popularny w PL | słabe API headless, przestarzała architektura |
| BigCommerce | SaaS, dobre API | dubluje Shopify w portfolio |

## Konsekwencje
- PRD-010 przepisane na Shopware. Skill `ecomm-platform-salesforce` zastąpiony przez `ecomm-platform-shopware`.
- Zestaw platform: dwie „PHP/self-hosted” (Woo, Shopware), jedna „Node/self-hosted” (Medusa), jedna SaaS (Shopify).
- Reguły rekomendera: Shopware punktuje za B2B, wiele krajów/języków, rynek DACH, duży katalog i budżet M/L.
