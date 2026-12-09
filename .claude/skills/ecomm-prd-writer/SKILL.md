---
name: ecomm-prd-writer
description: Write or update PRDs and ADRs for the Ecommgenerator factory in docs/prd and docs/adr using the house format (goal, users, scope, FR/NFR with stable ids, acceptance criteria, out of scope, dependencies, open questions). Use when a new component, adapter or significant change is proposed, or a requirement is discovered during implementation.
---

# PRD i ADR fabryki

## PRD (`docs/prd/PRD-NNN-<nazwa>.md`)
Sekcje w tej kolejności: Cel · Użytkownicy · Zakres · Wymagania funkcjonalne · Wymagania niefunkcjonalne · Kryteria akceptacji · Poza zakresem · Zależności · Otwarte.

- Id wymagań: `FR-NNN-MM`, `NFR-NNN-MM`. **Nigdy nie zmieniaj numeracji istniejących** — usunięte wymaganie zostaje z dopiskiem „~~…~~ (usunięte RRRR-MM-DD, powód)”. Zadania w task-managerze cytują te id.
- Każde wymaganie testowalne: da się napisać test albo kryterium akceptacji, które je sprawdza.
- Kryteria akceptacji odwołują się do fixture'ów (`fixtures/manifests/*`), nie do „działa”.
- Dopisz PRD do `docs/prd/README.md` (tabela) i do roadmapy, jeśli tworzy nową fazę.

## ADR (`docs/adr/NNN-<nazwa>.md`)
Szablon `docs/adr/000-template.md`. Pisz ADR, gdy decyzja jest trudna do odwrócenia albo dotyczy kontraktu (manifest, lock, interfejs adaptera, determinizm). Status `proposed` → `accepted` po zgodzie użytkownika.

## Styl
Polski, krótko, tabele zamiast akapitów, gdzie się da. Bez marketingu. Liczby zamiast przymiotników („< 30 min”, nie „szybko”).
