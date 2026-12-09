# ADR-001 — Fabryka w jednym repo, każdy sklep w osobnym repo

- **Status:** accepted (Q4: na razie repozytoria lokalne, 2026-12-08)
- **Data:** 2026-12-08

## Kontekst
Każdy sklep ma mieć osobne repozytorium (wymóg). Generator też ma być w osobnym repo. Trzeba zdecydować, jak powiązać jedno z drugim, żeby dało się odtworzyć wynik i robić aktualizacje.

## Decyzja
- `ecommgenerator` — monorepo fabryki (wizard, CLI, rdzeń, adaptery, szablony React, rejestr, startery).
- `shop-<slug>` — jedno repo na sklep, tworzone przez generator. Nie ma zależności runtime od fabryki. Powiązanie wyłącznie przez `ecomm.manifest.yaml` + `ecomm.lock.json`. Kod szablonu i klienta platformy jest wkopiowany (ADR-006).
- **Lokalizacja (Q4): na razie wyłącznie lokalnie.** Domyślny katalog sklepów: `D:/projekty/ecomm-shops/shop-<slug>` (flaga `--out` lub zmienna w konfiguracji CLI, **nie** pole manifestu, bo miejsce zapisu nie wpływa na treść). `ecomm publish` robi lokalne `git init` + pierwszy commit. Wypychanie na GitHub (`--github <org>`) zostaje w kodzie jako opcja wyłączona, dopóki nie wskażesz organizacji.
- Startery i szablony żyją w fabryce, wersjonowane razem z generatorem.

## Rozważane opcje
| Opcja | Za | Przeciw |
|---|---|---|
| Fabryka + repo per sklep, startery w fabryce (**wybrana**) | jedna wersja = spójny output; prosty release | fabryka rośnie |
| GitHub template repos per platforma | natywne „Use this template” | brak parametryzacji, dryf między szablonami, trudna powtarzalność |
| Monorepo ze wszystkimi sklepami | łatwy upgrade hurtem | sprzeczne z wymaganiem; dostęp klientów do cudzych sklepów |
| Git submodule fabryki w sklepie | jawna wersja | uciążliwe w pracy, niepotrzebne w runtime |

## Konsekwencje
- `ecomm verify` / `ecomm upgrade` biorą fabrykę w wersji z locka (lokalnie: checkout tagu fabryki w katalogu tymczasowym).
- Fabryka ma tagi semver w swoim (na razie lokalnym) repo.
