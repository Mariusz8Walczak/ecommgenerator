# ADR-014 — Sklep na żywo na Saleor (Python) z aplikacją płatności Stripe, na własnym serwerze

- **Status:** accepted (decyzja użytkownika 2026-12-09)
- **Data:** 2026-12-09
- **Zastępuje:** ADR-013 (Medusa + AWS)

## Kontekst
Docelowa rola rekrutacyjna: senior fullstack w domenie zapobiegania chargebackom. Stos firmy to **Python**, React i AWS. ADR-013 wybrał Medusę (Node/TypeScript), która nie pokazuje Pythona. Użytkownik zdecydował też, że sklep **nie** stoi na AWS, tylko na jego własnym serwerze, i że ma działać dziś, a nie za kilka dni.

## Decyzja
Showcase to trzy różne repozytoria. Każde ma własny projekt w task-managerze:

| Repo | Projekt task-managera | Zawartość |
|---|---|---|
| `voltaic-supply` | `voltaic-shopify` | storefront React na Shopify, wygenerowany z fabryki (ADR-009), tryb mock, Docker + Caddy |
| `saleor-stripe-payments` | `saleor-stripe-payments` | aplikacja płatności Stripe dla Saleora w Pythonie (FastAPI): Transaction API, webhooki Stripe, idempotencja, automat stanów, spory i ostrzeżenia o fraudzie na zamówieniu |
| `voltaic-live` | `voltaic-live` | Voltaic Supply na **Saleor** (Python/Django, GraphQL) + storefront `atelier`, płatności przez `saleor-stripe-payments`; Docker Compose + Caddy na własnym serwerze |

Klient Saleor dla storefrontu powstaje najpierw w `voltaic-live`. Do fabryki trafi później jako piąta platforma (osobny ADR). Kolejka i harmonogram działają w procesie aplikacji albo w Postgresie, bez usług AWS.

## Rozważane opcje
| Opcja | Za | Przeciw |
|---|---|---|
| A. Saleor + aplikacja płatności w Pythonie, własny serwer (wybrana) | Python, React, webhooki i spory w jednym; pełna kontrola; bez kosztów chmury | klient Saleor poza fabryką (do przeniesienia); brak „AWS” w portfolio |
| B. Medusa + AWS (ADR-013) | gotowy starter Medusy | Node zamiast Pythona; AWS odrzucony przez użytkownika; czas |
| C. Trzy sklepy na Shopify | najszybciej | dla oceniającego wyglądają jak jeden projekt pokazany trzy razy; brak Pythona i płatności |

## Konsekwencje
- ADR-013 i PRD-016 w wersji Medusa/AWS są nieaktualne. Zakres sklepu na żywo opisują projekty `saleor-stripe-payments` i `voltaic-live` w task-managerze.
- Brak kluczy Stripe i Stripe CLI na maszynie: testy działają offline (podpisane payloady testowe, `stripe-mock`). Pełna ścieżka płatności wymaga kluczy testowych Stripe od użytkownika.
- Publikacja każdego repo i wdrożenie na serwer odbywają się po osobnym potwierdzeniu użytkownika.
- W decku slajd „Next: payments” opisuje Saleor + Python + własny serwer zamiast AWS.
