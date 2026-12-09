# 00 — Wizja

## Problem

Każdy nowy sklep zaczyna się od tych samych rozmów i tych samych decyzji: co sprzedajemy, na jakiej platformie, jaki szablon, jakie płatności i dostawy, co przenosimy ze starej strony. Dziś te decyzje żyją w mailach i głowach, a wynik zależy od tego, kto i kiedy robił projekt. Dwa podobne sklepy wychodzą różne, a trzeci trzeba robić od zera.

## Cel

Narzędzie, które z **ustrukturyzowanego wkładu** robi **powtarzalny punkt startu** sklepu:

1. **Wizard** prowadzi przez zebranie danych (co sprzedajemy, elementy, obecna strona, marka, prawo, integracje).
2. **Rekomender** proponuje platformę (WooCommerce / Medusa / Shopify / Shopware) i preset szablonu React z rejestru — z uzasadnieniem, które da się sprawdzić.
3. **Generator** tworzy osobne repo `shop-<slug>` z:
   - backendem na wybranej platformie i storefrontem React z presetem szablonu (lokalnie uruchamialnymi),
   - opisem projektu (`docs/00-brief.md`), PRD sklepu, planem migracji, checklistą startu,
   - skillami i `CLAUDE.md` dla agentów, którzy będą sklep rozwijać,
   - planem zadań (`taskplan.json`) gotowym do wgrania do task-managera.
4. **Weryfikacja**: ponowne wygenerowanie z tego samego manifestu daje zerowy diff.

## Miary sukcesu

| Miara | Cel v1 |
|---|---|
| Czas od wypełnienia wizarda do uruchomionego lokalnie sklepu (Woo/Medusa) | < 30 min |
| Powtarzalność: `ecomm verify` na repo sklepu | diff = 0 dla 100% fixture'ów |
| Ręczne poprawki briefu/PRD po wygenerowaniu | tylko treści biznesowe, zero struktury |
| Pilot: obecny sklep WooCommerce przepuszczony przez generator | brief + PRD + taskplan zaakceptowane bez przepisywania |

## Zakres v1

- Manifest + schemat + walidacja + kanonikalizacja.
- Rekomender platformy i szablonu (reguły).
- Generator dokumentów (brief, PRD, migracja, launch checklist, taskplan).
- Adapter WooCommerce (pilot), potem Medusa.
- Wizard (lokalna aplikacja webowa) i CLI na tym samym rdzeniu.
- Bootstrap repo sklepu (git init, opcjonalnie `gh repo create`).

## Poza zakresem v1

- Hosting produkcyjny i DNS (generujemy checklistę i konfigurację, nie klikamy w panelach).
- Pełna migracja danych 1:1 z dowolnej platformy (v1: import z CSV/WooCommerce REST do Woo/Medusa).
- Więcej niż jeden szablon React (v1: `atelier` z presetami).
- Page builder w przeglądarce.
- Generowanie grafik/logo.
- Wielu użytkowników wizarda i uprawnienia (v1 to narzędzie wewnętrzne, jedna osoba).
