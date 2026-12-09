# PRD-001 — Manifest

## Cel
Jeden, walidowalny i kanoniczny format wkładu dla sklepu, z którego korzystają wizard, CLI, rekomender i generator.

## Użytkownicy
- Osoba prowadząca projekt (wypełnia przez wizard lub YAML).
- Agent (czyta/edytuje YAML, zna schemat dzięki JSON Schema).
- Generator i rekomender (konsumenci).

## Zakres
Pakiet `packages/manifest`: schemat Zod, eksport JSON Schema, `parse`, `canonicalize`, `hash`, migracje wersji schematu, metadane pól dla wizarda.

## Wymagania funkcjonalne
| Id | Wymaganie |
|---|---|
| FR-001-01 | Schemat obejmuje sekcje A–L z `docs/03-intake-data-spec.md`, z tymi samymi nazwami pól. |
| FR-001-02 | Każde pole ma metadane: `label` (PL), `help` (PL), `level` (`required`/`recommended`/`optional`), `step` (krok wizarda). |
| FR-001-03 | Każde pole wyboru dopuszcza `unknown`; `unknown` w polu `required` nie blokuje walidacji, ale generuje pozycję w „Otwartych pytaniach”. |
| FR-001-04 | Listy są oznaczone jako `set` (kolejność bez znaczenia → sortowane) albo `ordered` (zachowane). |
| FR-001-05 | `canonicalize(m)` jest idempotentne: `canonicalize(canonicalize(m)) == canonicalize(m)`. |
| FR-001-06 | `hash(m)` = SHA-256 kanonicznego JSON (klucze posortowane, bez białych znaków). |
| FR-001-07 | Sekrety tylko jako `{ secretRef: "NAME" }`; walidator odrzuca wartości wyglądające na klucze (heurystyka: długie ciągi base64/hex w polach `access`, `integrations`). |
| FR-001-08 | `schemaVersion` + migracje `vN → vN+1` jako czyste funkcje z testami. |
| FR-001-09 | Eksport `manifest.schema.json` do repo (dla podpowiedzi w IDE przez `# yaml-language-server: $schema=`). |
| FR-001-10 | Błędy walidacji po polsku, ze ścieżką (`catalog.variants[0].attribute`). |
| FR-001-11 | Pola decyzji: `platform.choice`, `template.choice` z `decidedBy: user | recommender@x.y.z` i `rationale` (lista id reguł). |

## Wymagania niefunkcjonalne
| Id | Wymaganie |
|---|---|
| NFR-001-01 | Zero zależności od czasu, sieci i `process.env`. |
| NFR-001-02 | 100% pokrycia gałęzi dla `canonicalize` i migracji. |

## Kryteria akceptacji
- 3 fixture'y (`minimal`, `pilot-woocommerce`, `b2b-medusa`) przechodzą walidację.
- Test permutacji: 50 losowych (seedowanych) permutacji kluczy i list `set` ⇒ ten sam hash.
- JSON Schema podpięty w VS Code daje podpowiedzi w `ecomm.manifest.yaml`.

## Poza zakresem
UI formularza (PRD-005). Rekomendacje (PRD-002).

## Zależności
ADR-002, ADR-004.

## Otwarte
Q1, Q2 z `05-open-questions.md` mogą dodać pola w `catalog` i `template`.
