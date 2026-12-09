---
name: ecomm-intake
description: Collect and structure client input for a new shop into an ecomm.manifest.yaml - what is sold, required store elements, current site, brand, legal, integrations. Use when the user pastes info about a client/store, shares a current shop URL or screenshots, or asks "jakich danych potrzebujesz", "co mam przygotować", "zbierz wymagania".
---

# Intake — od surowych informacji do manifestu

Źródło prawdy o polach: `docs/03-intake-data-spec.md` (sekcje A–L, poziomy W/Z/O). Schemat: `packages/manifest` (gdy istnieje) / `manifest.schema.json`.

## Procedura
1. **Rozłóż materiał** od użytkownika na sekcje A–L. Każdy fakt przypisz do konkretnego pola. Zapisz, skąd pochodzi (np. „z maila 2026-12-08”, „ze zrzutu checkoutu”) w komentarzu YAML przy polu.
2. **Fakty vs. wnioski.** Fakt podany wprost → wartość. Twój wniosek (np. „widzę na zrzucie InPost”) → wartość + komentarz `# inferred: <z czego>`, a w podsumowaniu poproś o potwierdzenie. Brak → `unknown`.
3. **Obecna strona.** Jeśli jest URL i użytkownik pozwala: przejrzyj stronę (home, kategoria, produkt, koszyk) i wypisz zaobserwowane moduły (płatności, dostawy, filtry, konto, blog). Nie loguj się nigdzie bez zgody. Dostępy (klucze REST) tylko jako `secretRef` — wartości nigdy w manifeście ani w czacie.
4. **Próbka produktów.** Poproś o 10–20 produktów w formacie źródłowym. Na jej podstawie wypełnij `catalog.variants`, `catalog.attributes`, `productData.source`.
5. **Podsumuj braki** w tabeli: pole · poziom · pytanie do klienta po polsku, prostym językiem (bez żargonu). Pola W na górze.
6. **Zapisz manifest** do `workspace/<slug>/ecomm.manifest.yaml` (katalog ignorowany przez git) i uruchom walidację.

## Pytania, które zawsze warto zadać (bo zmieniają platformę)
- Ile produktów i czy szybko będzie ich przybywać? (`skuCount`)
- Czy sprzedajecie firmom z cenami indywidualnymi? (`market.segments`, `pricing`)
- Czy musicie zostać na WordPressie / macie już licencję na coś? (`platform.constraints`)
- Ile języków i walut? (`market`)
- Z czym musi się zgadzać stan magazynu — ERP? (`integrations.erp`)
- Jaki budżet miesięczny na platformę i aplikacje? (`budgetTier`)

## Czego nie robić
- Nie wybieraj platformy w tym kroku — to robi rekomender (`ecomm-platform-selector`).
- Nie uzupełniaj kolorów/fontów „na oko” bez oznaczenia `inferred`.
- Nie przepisuj danych osobowych klientów sklepu do manifestu.
