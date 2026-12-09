# PRD-005 — Wizard

## Cel
Mała aplikacja webowa, która prowadzi krok po kroku przez zebranie wkładu, pokazuje rekomendacje z uzasadnieniem i na końcu generuje projekt — z podglądem opisu projektu na żywo.

## Użytkownicy
v1: osoba prowadząca projekt (lokalnie / wewnętrznie). v2: klient wypełniający sekcje biznesowe przez link (Q5).

## Kroki
| # | Krok | Sekcja manifestu | Co pokazuje obok |
|---|---|---|---|
| 1 | Projekt i klient | `project` | — |
| 2 | Co sprzedajemy | `catalog` | upload próbki CSV → podgląd wykrytych kolumn |
| 3 | Klienci i rynki | `market` | — |
| 4 | Elementy sklepu | `features` | karty modułów z rejestru, dostępność per platforma (✓/✗) |
| 5 | Obecna strona | `currentSite` | checklist migracji |
| 6 | Platforma | `platform` | **ranking platform z punktami i powodami**; wybór `auto` lub ręczny |
| 7 | Szablon | `template` | **ranking presetów** `atelier` (niezależnie od platformy, z ukryciem tych, których `capabilities` platforma nie spełnia), podgląd na danych przykładowych |
| 8 | Marka | `brand` | podgląd palety i fontów |
| 9 | Prawo | `legal` | — |
| 10 | Integracje i infra | `integrations`, `infra` | lista `secretRef` do przygotowania |
| 11 | Podsumowanie | całość | brief, lista otwartych pytań, plan plików (`--dry-run`), hash manifestu |
| 12 | Generuj | — | ścieżka wyjściowa, wynik, przyciski: „Publikuj na GitHub”, „Wgraj taskplan” (każdy z potwierdzeniem) |

## Wymagania funkcjonalne
| Id | Wymaganie |
|---|---|
| FR-005-01 | Formularz budowany z metadanych schematu (PRD-001 FR-001-02) — brak ręcznie dublowanych pól. |
| FR-005-02 | Stan = manifest; autosave do `workspace/<slug>/ecomm.manifest.yaml` po każdym kroku. |
| FR-005-03 | Import istniejącego manifestu (YAML) i eksport w każdej chwili. |
| FR-005-04 | Panel boczny: podgląd `00-brief.md` renderowany tą samą funkcją co generator. |
| FR-005-05 | Kroki 6–7 wołają `packages/recommender`; wybór użytkownika zapisuje `decidedBy: user`, akceptacja rekomendacji — `decidedBy: recommender@x.y.z`. |
| FR-005-06 | Pole może być oznaczone „nie wiem” (`unknown`) jednym kliknięciem. |
| FR-005-07 | „Generuj” woła `generator-core` przez server action; wynik identyczny z CLI (test e2e porównuje hashe). |
| FR-005-08 | Efekty uboczne (GitHub, task-manager, docker) tylko po jawnym potwierdzeniu, z podglądem tego, co się stanie. |
| FR-005-09 | Wskaźnik kompletności: % pól W i Z wypełnionych. |

## NFR
- Działa lokalnie `pnpm --filter wizard dev`, bez bazy danych (pliki w `workspace/`, ignorowane przez git).
- Dostępność: nawigacja klawiaturą, etykiety pól (WCAG 2.2 AA).

## Kryteria akceptacji
- Wypełnienie pilota w wizardzie i ręczny YAML pilota ⇒ ten sam `manifestHash`.
- Ranking platform w kroku 6 = wynik `ecomm recommend`.

## Zależności
PRD-001–004.
