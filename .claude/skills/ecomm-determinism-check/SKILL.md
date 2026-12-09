---
name: ecomm-determinism-check
description: Mandatory gate before finishing any change to the generator, templates, registry, recommender rules, adapters or manifest schema - proves same input gives same output and decides the version bump. Use before calling generator work done, before a release, or when output differs between runs.
---

# Bramka powtarzalności

Kontrakt: `docs/02-determinism.md`. Ten skill to procedura.

## Kroki
1. **Statyka**: `pnpm lint` — brak `Date.now`, `new Date()`, `Math.random`, `randomUUID`, `process.env`, `fetch` w `packages/*`.
2. **Snapshoty**: `pnpm test` (golden). Jeśli są różnice:
   - zamierzone → `pnpm test -u`, przejrzyj diff snapshotów **plik po pliku**, opisz w PR, podbij wersję (niżej);
   - niezamierzone → to błąd, napraw przyczynę, nie aktualizuj snapshotów.
3. **Double-run**: `pnpm test:determinism` (generacja 2× do różnych katalogów, `TZ=UTC` vs `TZ=Pacific/Auckland`, `LANG=C` vs `pl_PL.UTF-8`, odwrócona kolejność czytania plików) ⇒ identyczne hashe.
4. **Permutacje**: test permutacji manifestu (klucze + listy `set`) ⇒ ten sam `manifestHash` i output.
5. **Verify**: dla każdego fixture'a `ecomm verify` na wygenerowanym katalogu = 0.

## Decyzja o wersji
| Zmiana | Bump |
|---|---|
| niekompatybilny schemat manifestu | MAJOR |
| zmienia output dla istniejącego fixture'a (szablon, reguła, fragment modułu, wersja wtyczki w rejestrze) | MINOR (+ `registryVersion`, jeśli zmiana w `registry/`) |
| bez wpływu na output | PATCH |

## Typowe przyczyny rozjazdu
- `Object.keys` na obiekcie z wejścia bez sortowania; `readdir` bez sortowania.
- `toLocaleString()` zależne od systemowego locale — używaj `Intl` z locale z manifestu.
- CRLF z Windowsa w szablonach — `.gitattributes` `* text=auto eol=lf`.
- Wersje „latest” w starterach — wszystko przypięte, lockfile obowiązkowy.
