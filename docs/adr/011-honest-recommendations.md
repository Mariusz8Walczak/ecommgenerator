# ADR-011 — Rekomendacje produktów: natywne Shopify + własny co-purchase, uczciwe etykiety

- **Status:** proposed
- **Data:** 2026-12-09

## Kontekst
Sklepy pokazowe mają mieć sekcje „Customers also bought”, „Frequently bought together”, „Complete the set” itd. Shopify Storefront API ma zapytanie `productRecommendations` z intencjami `RELATED` i `COMPLEMENTARY`. `RELATED` miesza jednak sygnały (historia zakupów, podobieństwo opisu), więc nie jest czystym „inni kupili też”. Nagłówek „Customers also bought” nad listą, która nie pochodzi z zakupów, wprowadza w błąd (FTC Act §5, w UE dyrektywa o nieuczciwych praktykach handlowych). Na dev store nie ma prawdziwych zamówień.

## Decyzja
Każdy widżet rekomendacji ma **źródło** i etykietę wynikającą ze źródła, a nie z marketingu:

| Źródło | Etykieta |
|---|---|
| własne zestawienie zamówień (`ecomm.also_bought`) | „Customers also bought” |
| `COMPLEMENTARY` lub ręczne `ecomm.pairs_with` | „Pairs well with” / „Complete the set” |
| `RELATED` | „You may also like” |
| historia klienta | „Buy again” |
| przeglądarka (localStorage) | „Recently viewed” |

„Customers also bought” liczy job w repo sklepu (`scripts/compute-also-bought.ts`, cron w CI). Job czyta zamówienia przez Admin API i zapisuje do metapola wyłącznie agregaty, z progiem minimalnego wsparcia (domyślnie ≥ 5 zamówień na parę). Dane osobowe nie są zapisywane. W trybie mock rekomendacje liczy deterministyczna reguła na katalogu testowym. Szczegóły opisuje PRD-013.

## Rozważane opcje
| Opcja | Za | Przeciw |
|---|---|---|
| A. Natywne intencje + własny co-purchase + etykiety wg źródła (wybrana) | prawdziwe dane, uczciwe etykiety, prywatność przez agregaty | trzeba zbudować job i próg |
| B. Tylko `productRecommendations(RELATED)` pod etykietą „Customers also bought” | zero pracy | etykieta nieprawdziwa |
| C. Aplikacja rekomendacji z App Store | ML out of the box | ręczna instalacja, koszt, czarna skrzynka, wolniejszy front |

## Konsekwencje
- `CommerceClient` dostaje opcjonalną capability `recommendations` (PRD-013, rozszerzenie PRD-011).
- Job działa w czasie pracy sklepu, a nie w ścieżce generowania, więc determinizm generatora (ADR-003) jest nienaruszony. Generator tylko wkopiowuje skrypt i workflow.
- Na dev store'ach seedujemy zamówienia testowe skryptem `scripts/seed-demo-orders.ts`, a sklep pokazuje stały baner „Demo store — synthetic data”. Bez banera byłby to fałszywy dowód społeczny.
