---
name: ecomm-taskmanager-sync
description: Push a generated shop's taskplan.json into the task-manager (mcp__task-manager__*) idempotently, and plan or update work for the Ecommgenerator factory itself (project slug ecommgen). Use after generating a shop, when asked to "wrzuć do task-managera", "zaplanuj zadania", or to pick the next factory task.
---

# Task-manager

Reguły serwera (twarde): wszystko po **angielsku**; komentarz zaczyna się od `[role: <planner|implementer|reviewer|deployer> | model: <model-id>]`; brak self-review (ten sam token nie przenosi REVIEW → DEPLOY); review tylko całych epików; nie kasujemy zadań — komentarz + CLOSED.

## A. Sync taskplanu sklepu
1. **Zgoda użytkownika** (efekt uboczny): pokaż projekt docelowy i liczby (epiki/zadania).
2. Wczytaj `taskplan.json` i `taskplan.state.json` (jeśli istnieje: mapowanie `key → {id, humanId}`).
3. Projekt: jeśli nie ma w state — `create_project({name, slug, description})`.
4. Anchor → epiki → zadania przez `execute` (batch), tylko brakujące klucze. Zależności `blockedBy` → `link_issues` po humanId.
5. Zapisz state (posortowany JSON). Ponowne uruchomienie = 0 nowych obiektów.
6. Zmiana treści zadania w taskplanie po syncu → `update_issue` tylko dla zadań w BACKLOG; inne → komentarz z różnicą.

## B. Praca nad fabryką (projekt `ecommgen`)
- Następne zadanie: `list_issues({projectSlug:"ecommgen", status:"BACKLOG", onlyUnblocked:true})`.
- Implementer: BACKLOG → IN_PROGRESS → REVIEW z komentarzem (co zrobione, jak sprawdzić, które FR z PRD pokryte).
- Opis zadania zawsze wskazuje PRD i id wymagań (np. `Implements PRD-001 FR-001-05`).
- Nowe wymaganie odkryte w trakcie → najpierw PRD, potem zadanie.
