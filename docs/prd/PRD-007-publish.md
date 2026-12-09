# PRD-007 — Bootstrap repo sklepu (lokalnie)

## Cel
Z wygenerowanego katalogu zrobić lokalne repozytorium git w powtarzalny sposób. GitHub później, po wskazaniu organizacji (Q4: „póki co u mnie”, ADR-001).

## Wymagania funkcjonalne
| Id | Wymaganie |
|---|---|
| FR-007-01 | `ecomm publish <dir>`: `git init -b main`, `.gitignore` ze startera, pierwszy commit `chore: generate shop from manifest <hash>` z datą autora = `project.startDate`. |
| FR-007-02 | Domyślny katalog sklepów `D:/projekty/ecomm-shops/` (konfiguracja CLI w `~/.ecommgen/config.json`, nie w manifeście). |
| FR-007-03 | Opcja `--github <org>` zaimplementowana, ale wyłączona flagą konfiguracji, dopóki nie wskażesz organizacji; wtedy: `gh repo create <org>/shop-<slug> --private --source <dir> --push`, odmowa, gdy repo istnieje, wymagane potwierdzenie. |
| FR-007-04 | Generuje workflow CI sklepu (`.github/workflows/verify.yml`: `ecomm verify` + lint + smoke test w Dockerze) — gotowy na moment przeniesienia na GitHub; lokalnie ten sam zestaw jako `pnpm check`. |
| FR-007-05 | Nigdy nie commituje `.env`, `workspace/`, plików z sekretami (skan przed commitem). |
| FR-007-06 | Rejestr lokalnych sklepów: `D:/projekty/ecomm-shops/index.json` (slug, ścieżka, platforma, wersja generatora) — do `ecomm list` i hurtowych `verify`/`upgrade`. |

## Kryteria akceptacji
- Fixture opublikowany lokalnie; `pnpm check` w repo sklepu przechodzi (`ecomm verify` = 0).
- `ecomm list` pokazuje sklep.

## Zależności
PRD-003, ADR-001.
