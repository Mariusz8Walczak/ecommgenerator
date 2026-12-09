---
name: ecomm-generate-shop
description: End-to-end runbook for producing a new shop with Ecommgenerator - from raw client info to manifest, recommendation, generation, verification, GitHub repo and task-manager plan. Use when the user says "zróbmy nowy sklep", "nowy ecomm", "wygeneruj sklep dla X", gives info about a client's store, or asks what the next step for a shop is.
---

# Generowanie sklepu — runbook

Kolejność jest stała. Nie przeskakuj kroków; każdy ma bramkę.

| # | Krok | Skill / komenda | Bramka (nie idziesz dalej, dopóki…) |
|---|---|---|---|
| 1 | Zebranie danych | `ecomm-intake` | sekcje A, B, C, D, K i `currentSite.whatWorks/whatHurts` mają wartość albo `unknown` |
| 2 | Manifest | zapis `workspace/<slug>/ecomm.manifest.yaml` | `pnpm ecomm validate` = OK |
| 3 | Rekomendacja | `pnpm ecomm recommend` + `ecomm-platform-selector` | użytkownik zaakceptował platformę i szablon (albo wybrał ręcznie) — zapisane w manifeście z `decidedBy` |
| 4 | Generacja | `pnpm ecomm generate <manifest> --out ../shop-<slug>` | brak błędów, `--dry-run` przejrzany |
| 5 | Weryfikacja | `ecomm-determinism-check` → `pnpm ecomm verify ../shop-<slug>` | diff = 0 |
| 6 | Przegląd briefu | otwórz `docs/00-brief.md` | użytkownik zna listę „Otwartych pytań” |
| 7 | Publikacja | `pnpm ecomm publish ../shop-<slug> --github <org>` | **jawna zgoda użytkownika** (tworzy repo na GitHubie) |
| 8 | Plan zadań | `ecomm-taskmanager-sync` | **jawna zgoda**; `taskplan.state.json` zapisany |
| 9 | Uruchomienie lokalne | skill platformy w repo sklepu (`shop-*-ops`) | sklep działa na localhost |

## Zasady
- Niczego nie zgaduj: brak informacji = `unknown`, nie wymyślona wartość. Wymyślona wartość niszczy powtarzalność, bo nie jest w wkładzie.
- Poprawki wyniku robisz **w manifeście** (albo w fabryce, jeśli to błąd szablonu), nigdy ręcznie w plikach `@generated`.
- Kroki 7 i 8 są efektami ubocznymi — pytaj o zgodę za każdym razem, podając cel (org/repo, projekt task-managera).
- Jeśli fabryka nie ma jeszcze danej komendy (wczesne fazy), powiedz to wprost i wskaż zadanie w task-managerze `ecommgen`, które ją dostarcza.
