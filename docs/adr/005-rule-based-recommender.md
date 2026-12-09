# ADR-005 — Rekomendacja platformy i szablonu jako punktacja reguł

- **Status:** proposed
- **Data:** 2026-12-08

## Kontekst
Wizard ma „polecać” platformę i szablon. Polecenie musi być powtarzalne i dać się obronić przed klientem.

## Decyzja
- Każda reguła w `registry/rules/*.yaml` ma: `id`, warunek na manifeście (prosty DSL: `path`, `op`, `value`), efekt (`platform: +N/-N` albo `exclude`), `reason` (tekst PL).
- Wynik = suma punktów; `exclude` eliminuje opcję (np. „B2B z cennikami per klient + budżet S” → wyklucza Shopware). Remis: kolejność alfabetyczna id.
- Rekomender zwraca ranking z listą reguł, które zadziałały — wizard to pokazuje, brief to cytuje.
- Szablony/presety: to samo, ale niezależnie od platformy (ADR-006), z wykluczeniem presetów wymagających `capabilities`, których platforma nie ma; dodatkowe reguły na niszę (`catalog.categories`, `brand.tone`), liczbę SKU, potrzebne typy stron.

## Konsekwencje
Zmiana reguły = zmiana outputu = bump MINOR i aktualizacja snapshotów. Reguły mają testy jednostkowe z manifestami fixture.
