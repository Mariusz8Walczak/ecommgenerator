# CLAUDE.md — Ecommgenerator (repo fabryki)

To repo to **fabryka**, nie sklep. Sklepy powstają w osobnych repozytoriach `shop-<slug>` (patrz ADR-001).

## Zasady, których nie łamiemy

1. **Manifest jest jedynym źródłem prawdy.** Wszystko, co generator produkuje, wynika z `ecomm.manifest.yaml` + wersji generatora + wersji rejestru. Żadnych ukrytych wejść (zmienne środowiskowe, data, losowość, odpowiedzi sieci) w ścieżce generowania. Patrz `docs/02-determinism.md`.
2. **Bez LLM w ścieżce generowania.** Scaffold, dokumenty, plan zadań — wyłącznie szablony + reguły. LLM wolno używać tylko w krokach *enrichment* (np. teksty), a ich wynik jest zapisywany w repo i ma klucz = hash wejścia (ADR-003).
3. **Rekomendacje są regułami, nie opinią.** Wybór platformy i szablonu liczy `packages/recommender` z tabel w `registry/`. Każda rekomendacja ma uzasadnienie (punkty + reguły, które zadziałały).
4. **Zmiana wyniku = nowa wersja.** Każda zmiana, która zmienia output dla istniejącego manifestu, wymaga podbicia wersji generatora (semver) i aktualizacji snapshotów w `fixtures/`.
5. **Sekrety nigdy w manifeście.** Manifest trzyma tylko *nazwy* sekretów (`secretRef`); wartości są w `.env` / menedżerze sekretów repo sklepu.

## Język

- Dokumentacja i komunikacja z użytkownikiem: polski.
- Kod, identyfikatory, klucze manifestu, commit messages: angielski.
- Task-manager (`mcp__task-manager__*`, projekt `ecommgen`): **wyłącznie angielski** — wymóg serwera.

## Stack (ADR-004)

pnpm workspaces, TypeScript (strict), Node 22. Zod (schemat manifestu → JSON Schema), Eta (szablony plików), Vitest (snapshoty), commander (CLI). Storefront: czysty React + React Router v7 (SSR), CSS Modules + tokeny (ADR-006). Platformy: WooCommerce, Medusa, Shopify, Shopware (ADR-007). Repozytoria sklepów lokalnie w `D:/projekty/ecomm-shops/`.

## Jak pracować

- Przed zadaniem: przeczytaj PRD komponentu w `docs/prd/` i właściwy skill w `.claude/skills/`.
- Zadania bierz z task-managera: `list_issues(projectSlug:"ecommgen", status:"BACKLOG", onlyUnblocked:true)`. Komentarze zaczynaj od `[role: … | model: …]`.
- Zmiana schematu manifestu → skill `ecomm-manifest-schema`. Nowa platforma / zmiana adaptera → `ecomm-adapter-authoring` + skill platformy. Przed oddaniem czegokolwiek, co generuje pliki → `ecomm-determinism-check`.
- Nowa decyzja architektoniczna → nowy plik w `docs/adr/` (szablon: `docs/adr/000-template.md`).

## Komendy

```bash
pnpm i
pnpm test                       # unit + golden snapshots (fixtures/snapshots; świadoma zmiana: npx vitest run -u + bump wersji)
pnpm typecheck
pnpm ecomm validate <manifest>  # walidacja + kanonikalizacja
pnpm ecomm recommend <manifest> # rekomendacja platformy i szablonu z uzasadnieniem (--apply zapisuje decyzję)
pnpm ecomm generate <manifest> [--out <dir>] [--force] [--dry-run]   # domyślnie D:/projekty/ecomm-shops/shop-<slug>
pnpm ecomm verify <dir-sklepu>  # ponowna generacja + diff = 0
pnpm ecomm registry-check       # walidacja registry/
pnpm schema:export              # manifest.schema.json po zmianie schematu
pnpm --filter wizard dev        # (docelowo, faza 4)
```
