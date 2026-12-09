# ADR-010 — Zgodność z przepisami jako dane: profile rynku × kategoria produktu

- **Status:** proposed
- **Data:** 2026-12-09

## Kontekst
Sklepy pokazowe sprzedają w USA, a elektronika także w UE. Te same słuchawki wymagają innego zestawu informacji na karcie produktu w zależności od rynku:
- USA: FCC, Prop 65, gwarancja przed zakupem według Magnuson-Moss, ceny netto plus podatek stanowy,
- UE: dane producenta i ostrzeżenia według GPSR, etykieta energetyczna, piktogram ładowarki, ceny brutto z Omnibusem.

Jeśli zaszyjemy te warunki w komponentach (`if (country === 'US')`), każda zmiana przepisów oznacza zmianę kodu w każdym sklepie. Nie da się też wtedy zweryfikować, czy produkt ma komplet danych.

## Decyzja
Wymagania prawne opisujemy jako **dane w rejestrze**: `registry/compliance/<profil>.yaml`. Profil to rynek (`us`, `eu`), a w nim reguły dla kategorii produktu. Każda reguła mówi trzy rzeczy: jakie pola danych produkt musi mieć, który komponent je pokazuje i jaka jest waga braku (`block` lub `warn`). Profile wynikają **regułami** z `market.countries` i `catalog.niche`, więc manifest nie dostaje nowego pola. Dane produktu przechowujemy w metapolu Shopify `ecomm.compliance` (json) i w istniejącym `ecomm.food_info`. Import produktów (`scripts/import-products.ts`) odrzuca produkt, który narusza regułę `block`. Storefront pokazuje sekcje zgodności według profilu aktywnego rynku. Szczegóły opisuje PRD-014.

## Rozważane opcje
| Opcja | Za | Przeciw |
|---|---|---|
| A. Profile w rejestrze + metapola + walidacja przy imporcie (wybrana) | zmiana przepisu = zmiana danych i wersji rejestru; audytowalne; testowalne | trzeba zaprojektować schemat profili |
| B. Logika w komponentach storefrontu | prosto na start | rozproszona, nieaudytowalna, każdy sklep inaczej |
| C. Aplikacja zgodności z Shopify App Store | gotowe | ręczna instalacja, brak kontroli, nie pokazuje inżynierii |

## Konsekwencje
- Nowy katalog `registry/compliance/` i wersja rejestru wchodzą do locka. Zmiana profilu podbija `registryVersion`, zgodnie z zasadą 4 z CLAUDE.md.
- `pnpm ecomm registry-check` waliduje profile, a `ecomm compliance-check <katalog>` raportuje braki w danych produktów.
- Dokumentacja nie jest poradą prawną. Źródła i status ich weryfikacji są w `docs/reference/compliance-us-eu.md`. Przed użyciem w prawdziwym sklepie wymagana jest weryfikacja prawnika.
