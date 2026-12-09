# ADR-003 — Bez LLM w ścieżce generowania

- **Status:** proposed
- **Data:** 2026-12-08

## Kontekst
Opis projektu, PRD i taskplan „brzmią” jak zadania dla LLM, ale LLM nie daje gwarancji tego samego wyniku nawet przy temperature 0 (zmiany modelu, wersji, batchingu).

## Decyzja
- Pipeline generowania używa wyłącznie szablonów (Eta) i reguł z rejestru.
- Bogactwo tekstu w briefie/PRD bierze się z dobrze napisanych szablonów i fragmentów per moduł/platforma (`registry/modules/*/docs/*.md`), a nie z generacji.
- LLM wolno użyć w kroku `ecomm enrich` (opcjonalnym). Wynik trafia do `content/*.md` z nagłówkiem `inputHash`, jest commitowany i od tej pory jest wejściem. Zmiana wejścia ⇒ ostrzeżenie „stale”, regeneracja tylko na żądanie.
- Agenci (Claude) piszą i poprawiają **szablony i rejestr** w fabryce — to tam idzie ich praca, nie w pojedyncze wyniki.

## Konsekwencje
- Jakość dokumentów = jakość fragmentów w rejestrze. Każdy moduł musi mieć fragmenty: opis dla briefu, wymagania do PRD, zadania do taskplanu, punkty checklisty.
- Skill `ecomm-docs-authoring` opisuje, jak pisać takie fragmenty.
