# Showcase — briefy trzech sklepów

Wszystkie sklepy: rynek US, `en-US`, USD, Shopify dev store, storefront `atelier`, tryb mock + live (PRD-012). Nazwy marek są robocze i fikcyjne, do sprawdzenia w USPTO/EUIPO.

---

## 1. Voltaic Supply — elektronika (`circuit-spec`)

**Pozycjonowanie:** sklep z audio i akcesoriami do pracy zdalnej dla osób, które czytają specyfikacje.
**Rynki:** US (USD) + EU (EUR). Jedyny sklep dwurynkowy: tu pokazujemy normy europejskie obok amerykańskich.
**Persona:** „Dana, 34, product designer, remote”. Porównuje słuchawki po ANC, czasie pracy i kodekach i chce wiedzieć, czy ładowarka jest w zestawie.

| Element | Co pokazuje |
|---|---|
| Katalog (≈ 40 SKU, fikcyjne marki) | słuchawki, głośniki, ładowarki USB-C PD, huby, monitory, kamery, kable |
| Listing | filtry po parametrach (ANC, czas pracy, moc ładowarki, złącza) z liczbą wyników na żywo |
| Porównywarka | do 4 produktów, tabela z nagłówkami (dostępna), „pokaż tylko różnice” |
| Karta produktu, rynek US | FCC ID / SDoC, Prop 65 (gdy dotyczy), link do gwarancji przed zakupem, cena netto + podatek, czas wysyłki |
| Karta produktu, rynek UE | producent + osoba odpowiedzialna (GPSR), ostrzeżenia, CE + deklaracja, etykieta energetyczna (monitory) ze strzałką przy cenie, piktogram ładowarki (w zestawie / nie, W, USB PD), WEEE, cena brutto + Omnibus |
| Rekomendacje | „Compatible accessories” (ładowarka dobrana do mocy urządzenia), „Customers also bought”, „Frequently bought together” |
| Moment „wow” | przełączenie rynku US ↔ EU na tej samej karcie produktu przebudowuje sekcje prawne i format ceny |

## 2. Maison Aurel — biżuteria (`lumen-editorial`)

**Pozycjonowanie:** biżuteria premium i zegarki, ton redakcyjny.
**Rynek:** US (USD).
**Persona:** „Marcus, 41, kupuje prezent na rocznicę”. Nie zna rozmiaru pierścionka i chce wiedzieć, czy diament jest naturalny.

| Element | Co pokazuje |
|---|---|
| Katalog (≈ 30 SKU) | pierścionki, naszyjniki, kolczyki, zegarki; warianty: metal × rozmiar |
| Strona główna | lookbook redakcyjny z hotspotami produktów (przyciski z nazwą, obsługa klawiaturą) |
| Karta produktu | ujawnienia FTC Jewelry Guides: próba metalu (14K/18K), kamień natural / lab-grown / simulant, obróbka; przewodnik rozmiarów jako tabela + kalkulator; opcja pakowania na prezent |
| Rekomendacje | „Complete the set” (komplementarne), „You may also like” |
| Moment „wow” | typografia i fotografia na poziomie marki premium przy Lighthouse 95+/100 |

## 3. Greenfold Market — żywność (`harvest-fresh`)

**Pozycjonowanie:** lokalny market z dostawą produktów świeżych i spiżarnianych.
**Rynek:** US (USD), dostawa lokalna z oknami czasowymi.
**Persona:** „Priya, 29, alergia na orzechy i sezam”. Robi cotygodniowe zakupy i chce je powtarzać jednym kliknięciem.

| Element | Co pokazuje |
|---|---|
| Katalog (≈ 60 SKU) | warzywa, owoce, pieczywo, nabiał, spiżarnia; warianty wagowe (lb/oz) |
| Listing | filtry „free from” (9 głównych alergenów US, w tym sezam), dieta (vegan, gluten-free) |
| Karta produktu | skład, alergeny wyróżnione tekstem (nie tylko kolorem), wartości odżywcze jako tabela HTML, przechowywanie, informacja o produkcie łatwo psującym się |
| Koszyk | wybór okna dostawy, pasek „do darmowej dostawy brakuje $X” |
| Rekomendacje | „Buy again” (zalogowany), „Frequently bought together” |
| Moment „wow” | „free from: sesame, peanuts” filtruje cały katalog, a komunikat o liczbie wyników ogłasza czytnik ekranu |

---

## Wspólne dla trzech
Ten sam silnik, trzy manifesty, trzy różne sklepy. W każdym README jest sekcja „How this repo was generated” z fragmentem manifestu i komendą `ecomm generate`. Zdjęcia to rendery z Blendera (fikcyjne produkty, bez prawdziwych marek) albo materiały na licencji pozwalającej na publiczne repo (PRD-012 FR-012-10).
