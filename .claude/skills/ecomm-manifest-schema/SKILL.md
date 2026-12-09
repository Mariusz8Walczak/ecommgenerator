---
name: ecomm-manifest-schema
description: Rules for changing the ecomm.manifest.yaml schema in packages/manifest - adding or renaming fields, set vs ordered lists, unknown values, secretRef, schemaVersion bumps and migrations, wizard metadata. Use before touching packages/manifest, manifest.schema.json, or when a new intake field is needed.
---

# Zmiany schematu manifestu

## Checklista każdej zmiany
1. **Spec najpierw**: dopisz pole do `docs/03-intake-data-spec.md` (sekcja, poziom W/Z/O, przykład).
2. **Schemat Zod** z metadanymi: `label` (PL), `help` (PL), `level`, `step`. Bez metadanych wizard nie pokaże pola.
3. **Listy**: zdecyduj `set` (sortowana przy kanonikalizacji) czy `ordered`. Domyślnie `set`. `ordered` tylko gdy kolejność niesie znaczenie (menu, kroki, priorytety).
4. **Wartości wyboru**: zawsze dopuszczaj `unknown`.
5. **Sekrety**: tylko `{ secretRef: "UPPER_SNAKE" }`.
6. **Domyślne wartości** ustawiaj w `canonicalize`, nie w generatorze — wtedy są widoczne w zapisanym manifeście.
7. **Kompatybilność**:
   - nowe pole opcjonalne / z domyślną wartością → MINOR (jeśli zmienia output) lub PATCH,
   - zmiana nazwy, typu, usunięcie → `schemaVersion++`, migracja w `packages/manifest/migrations/vN-to-vN+1.ts` (czysta funkcja + test), MAJOR generatora.
8. **Fixture'y**: zaktualizuj `fixtures/manifests/*`, regeneruj `manifest.schema.json`, uruchom `ecomm-determinism-check`.

## Konwencje nazw
- camelCase, angielski, rzeczowniki dla sekcji (`catalog`, `market`), przymiotniki/boolean z `is`/`has` tylko gdy to naprawdę flaga.
- Id modułów: `<kategoria>.<nazwa>` (`payment.przelewy24`, `shipping.inpost-lockers`).
- Kody: kraje ISO-3166-1 alpha-2, waluty ISO-4217, języki BCP-47 (`pl`, `en`, `de`).

## Antywzorce
- Pole „notes” jako wór na wszystko — jeśli informacja wpływa na output, musi mieć własne pole.
- Pole obliczane (np. „rekomendowana platforma”) bez `decidedBy`.
