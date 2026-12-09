# PRD-004 — Dokumenty sklepu i taskplan

## Cel
„Od razu opis projektu”: z manifestu powstaje komplet dokumentów sklepu i plan zadań do task-managera — bez LLM, z fragmentów w rejestrze.

## Zakres
`packages/docs-gen`, `packages/taskplan`, fragmenty dokumentów w `registry/modules/*/docs/` i `registry/platforms/*/docs/`, skill `ecomm-taskmanager-sync`.

## Dokumenty sklepu
| Plik | Zawartość |
|---|---|
| `docs/00-brief.md` | kto, co, dla kogo, cel; platforma i szablon z uzasadnieniem; lista modułów; zakres migracji; **Otwarte pytania** (wszystkie `unknown`); ryzyka (z reguł) |
| `docs/01-prd.md` | wymagania funkcjonalne per obszar (katalog, koszyk, checkout, konto, treści, integracje) złożone z fragmentów modułów; NFR (wydajność, WCAG, RODO, Omnibus); kryteria akceptacji |
| `docs/02-architecture.md` | platforma, mapa modułów → wtyczki/aplikacje/pakiety z wersjami, integracje, środowiska, diagram mermaid |
| `docs/03-data-migration.md` | źródła, mapowanie pól, kolejność importu, mapa przekierowań (z `traffic.topUrls`), weryfikacja |
| `docs/04-content-plan.md` | strony do przygotowania, kategorie wymagające treści, kto dostarcza |
| `docs/05-launch-checklist.md` | prawo (regulamin, RODO, Omnibus, EAA), płatności testowe, maile transakcyjne, SEO, analityka i consent, backupy, monitoring |

## Wymagania funkcjonalne
| Id | Wymaganie |
|---|---|
| FR-004-01 | Każdy dokument ma nagłówek `@generated` z wersją i `manifestHash`. |
| FR-004-02 | Sekcja „Otwarte pytania” listuje każde pole `unknown` z etykietą PL i krokiem wizarda. |
| FR-004-03 | Fragmenty modułów są składane w kolejności: kategoria modułu (stała lista), potem id. |
| FR-004-04 | Wymagania w PRD sklepu mają id `REQ-<obszar>-<nn>` nadawane deterministycznie (kolejność składania). |
| FR-004-05 | `taskplan.json`: `{project:{slug,name,description}, anchor:{title,description}, epics:[{key,title,description,issues:[{key,type,title,description,priority,tags,blockedBy[]}]}]}` — po angielsku (wymóg task-managera), klucze stabilne (`epic.catalog`, `issue.catalog.import-products`). |
| FR-004-06 | Epiki domyślne = fazy z `delivery.phases`; zadania z `registry/modules/*/docs/tasks.yaml` + zadania platformy + zadanie discovery dla każdego `unknown`. |
| FR-004-07 | Skill `ecomm-taskmanager-sync` wgrywa taskplan przez MCP (`execute`), zapisuje mapowanie `key → humanId/id` w `taskplan.state.json`; ponowny sync tworzy tylko brakujące. |
| FR-004-08 | Wizard pokazuje podgląd `00-brief.md` na żywo (ta sama funkcja renderująca). |

## Kryteria akceptacji
- Brief pilota czytelny dla klienta bez edycji struktury; wszystkie `unknown` widoczne.
- `taskplan.json` pilota wgrany do task-managera, drugi sync nie tworzy duplikatów.

## Zależności
PRD-001, PRD-002, PRD-003, ADR-003.
