# ADR-013 — Sklep „na żywo”: Medusa v2 + Stripe na AWS, z usługą monitoringu sporów w Pythonie

- **Status:** superseded by ADR-014
- **Data:** 2026-12-09

## Kontekst
Showcase (ADR-009, PRD-012) to trzy publiczne repa na Shopify. Jeden sklep ma dodatkowo działać **na prawdziwej infrastrukturze**. Docelowa rola rekrutacyjna to senior fullstack w domenie płatności i zapobiegania chargebackom. Wymagany stos to **Python, React, AWS**. Liczą się webhooki, integracje z procesorami płatności, przypadki brzegowe, niezawodność i obserwowalność oraz dowiezienie projektu od A do Z razem z DevOps.

Porównanie platform pod ten cel:

| Kryterium roli | Shopify (dev store) | Medusa v2 + Stripe na AWS |
|---|---|---|
| Płatności i webhooki | checkout i płatności to czarna skrzynka; na dev store nie da się wywołać prawdziwego sporu | Stripe w trybie testowym: karty testowe wywołują spory i ostrzeżenia o fraudzie, a webhooki obsługujemy sami |
| AWS / DevOps | niepotrzebne (SaaS + hosting frontu) | ECS Fargate, RDS, ElastiCache, S3/CloudFront, IaC, alarmy |
| Python | brak naturalnego miejsca | usługa sporów (Lambda) jako realny komponent |
| React | storefront | storefront + widżet w panelu admina Medusy |
| Własność end-to-end | backend nie jest nasz | cały system jest nasz |
| Znajomość Shopify | ✔ | ✘ (pokrywają ją trzy repa showcase) |

## Decyzja
Sklep na żywo to **Voltaic Supply** (elektronika, kategoria o wysokim ryzyku sporów) na **Medusa v2 + Stripe (tryb testowy)**, wdrożony na **AWS** przez IaC. Obok działa usługa **`dispute-sentinel` w Pythonie**: Stripe webhooks → API Gateway → SQS → Lambda (z kolejką DLQ), idempotentnie po `event.id`, z weryfikacją podpisu. Reaguje na spory, ostrzeżenia o fraudzie i zwroty, a status sporu zapisuje w zamówieniu Medusy. Trzy repa Shopify zostają jako showcase znajomości Shopify (ADR-009). Ten sam storefront `atelier` na dwóch platformach dowodzi ADR-006. Szczegóły: PRD-016.

## Rozważane opcje
| Opcja | Za | Przeciw |
|---|---|---|
| A. Medusa + Stripe + AWS + usługa w Pythonie (wybrana) | trafia w każdy wymóg roli; prawdziwe webhooki i spory; cały system jest nasz | trzeba zbudować adapter Medusa (PRD-008) i infrastrukturę; koszt AWS |
| B. Shopify dev store jako sklep na żywo | adapter gotowy; najszybciej | brak AWS, Pythona i własnych webhooków płatności; checkout chroniony hasłem (O-4) |
| C. Medusa lokalnie w Dockerze, bez AWS | zero kosztów | „działa u mnie” nie dowodzi wdrożenia na produkcję |

## Konsekwencje
- Adapter Medusa (PRD-008) wchodzi przed sklep na żywo. Starter `starters/medusa` i klient `commerce-clients/medusa` już są, brakuje adaptera w `generator-core`.
- Nowe moduły rejestru: `payment.stripe` (provider Medusy `@medusajs/payment-stripe`) i `ops.dispute-sentinel`. Pliki usługi kopiuje generator deterministycznie, a sama usługa działa w czasie pracy sklepu, poza ścieżką generowania (ADR-003).
- Koszt AWS rzędu kilkudziesięciu USD miesięcznie (Fargate + RDS + Redis). Potrzebne są alarm budżetowy i `destroy` jedną komendą. Konto AWS i klucze Stripe (tryb testowy) podaje użytkownik, a trafiają one wyłącznie do menedżera sekretów (Secrets Manager / SSM), nigdy do repo.
- Prezentacja dostaje slajd o płatnościach i sporach (PRD-016 → `docs/showcase/presentation.md`).
- Repo sklepu na żywo: `shop-voltaic-supply-medusa`, publiczne na tych samych zasadach co ADR-009 (MIT, gitleaks, potwierdzenie przed publikacją).
