---
name: ecomm-docs-authoring
description: Write and change the Eta templates in packages/docs-gen that produce each shop's brief, PRD, architecture, data migration plan, content plan and launch checklist, plus the platform-level doc fragments. Use when the generated shop documents read badly, miss a section, or a new document type is needed.
---

# Szablony dokumentów sklepu

Dokumenty sklepu powstają bez LLM (ADR-003) — z szablonów w `packages/docs-gen/templates/` i fragmentów w `registry/modules/*/docs/`, `registry/platforms/*/docs/`.

## Zasady pisania szablonów
1. **Czytelnik**: `00-brief.md` — właściciel sklepu (prosty język, koszty, decyzje). `01-prd.md` i dalsze — wykonawca (testowalnie, id wymagań).
2. **Brak danych jest widoczny**: każde `unknown` renderuje się jako `> ❓ Do ustalenia: <etykieta pola>` i trafia do sekcji „Otwarte pytania”. Nigdy nie pomijaj sekcji po cichu.
3. **Determinizm**: iteruj po posortowanych kolekcjach; daty tylko z manifestu; liczby i ceny przez helpery z locale z manifestu.
4. **Język**: `delivery.docsLanguage` (domyślnie `pl`). Teksty stałe szablonu w plikach i18n (`templates/i18n/pl.yaml`), nie wpisane w kod.
5. **Uzasadnienia**: brief cytuje `rationale` rekomendacji (powody reguł), żeby klient widział „dlaczego ta platforma”.
6. **Nagłówek** `@generated` z wersją i `manifestHash` w każdym pliku.

## Test jakości (ręczny, przy zmianie szablonu)
Wygeneruj wszystkie fixture'y i przeczytaj brief każdego z nich jako klient: czy wiem, co dostanę, ile to kosztuje, czego ode mnie brakuje? Potem `ecomm-determinism-check`.
