# PRD-003 — Rdzeń generatora i CLI

## Cel
Czysta, deterministyczna funkcja `manifest → drzewo plików` + komendy CLI do walidacji, generowania i weryfikacji.

## Zakres
`packages/generator-core`, `apps/cli`, interfejs adaptera platformy.

## Wymagania funkcjonalne
| Id | Wymaganie |
|---|---|
| FR-003-01 | Pipeline: validate → canonicalize → recommend (gdy `auto`) → resolve → plan → render → write → lock (`docs/01-architecture.md`). |
| FR-003-02 | `plan()` zwraca posortowaną listę `{path, template, context, owner: generated|user}`; testowana snapshotem bez renderowania. |
| FR-003-03 | Interfejs adaptera: `id`, `version`, `resolveModules(m)`, `plan(m, resolved)`, `templatesDir`, `postGenerateSteps(m)` (opis kroków efektów ubocznych do wykonania przez CLI, nie wykonuje ich). |
| FR-003-04 | `render` w sandboxie: brak dostępu do `Date`, `Math.random`, sieci; helpery Eta deterministyczne (`slugify`, `formatPrice` z locale z manifestu). |
| FR-003-05 | `write`: LF, UTF-8 bez BOM, posortowana kolejność, nie nadpisuje plików `owner: user`, które już istnieją. |
| FR-003-06 | `ecomm.lock.json`: `generatorVersion`, `registryVersion`, `adapter{id,version}`, `manifestHash`, `files[{path, sha256, owner}]` — posortowane. |
| FR-003-07 | `ecomm verify <dir>` — regeneracja do katalogu tymczasowego wersją z locka, porównanie hashy plików `generated`; exit ≠ 0 przy różnicy, z listą plików. |
| FR-003-08 | `ecomm generate <manifest> --out <dir>` — odmawia zapisu do niepustego katalogu bez `--update`. |
| FR-003-09 | `ecomm upgrade <dir> --to <wersja>` — migracja manifestu + regeneracja + raport zmian (v1: tylko raport, bez automatycznego zapisu plików `user`). |
| FR-003-10 | `--dry-run` wypisuje plan i hashe bez zapisu. |

## Wymagania niefunkcjonalne
| Id | Wymaganie |
|---|---|
| NFR-003-01 | Generacja pilota < 5 s (bez efektów ubocznych). |
| NFR-003-02 | Testy: golden snapshots, double-run z różnym `TZ`/`LANG`, permutacje (`docs/02-determinism.md`). |

## Kryteria akceptacji
- `ecomm generate fixtures/manifests/pilot-woocommerce.yaml --out tmp/a` i `--out tmp/b` ⇒ identyczne drzewa.
- `ecomm verify tmp/a` ⇒ 0; po ręcznej zmianie pliku `generated` ⇒ ≠ 0 z nazwą pliku.

## Zależności
PRD-001, PRD-002.
