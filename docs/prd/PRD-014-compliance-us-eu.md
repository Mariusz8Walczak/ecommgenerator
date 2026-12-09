# PRD-014 — Zgodność z przepisami US i UE (profile rynku, dane produktu, prezentacja)

> Dokument opisuje mechanizm techniczny. Nie jest poradą prawną. Katalog przepisów, źródła i status weryfikacji: `docs/reference/compliance-us-eu.md`. Przed uruchomieniem prawdziwego sklepu wymagana jest weryfikacja prawnika.

## Cel
Każdy sklep z fabryki pokazuje kupującemu informacje wymagane na jego rynku i nie pozwala opublikować produktu bez danych obowiązkowych. Mechanizm: profile w rejestrze, metapola produktu, walidacja przy imporcie i komponenty storefrontu (ADR-010). Pierwsze profile: `us` i `eu`, z kategoriami elektronika, biżuteria i żywność.

## Użytkownicy
- Kupujący: widzi ostrzeżenia, gwarancję, etykiety i dane producenta przed zakupem.
- Właściciel sklepu: dostaje raport braków, zanim produkt trafi do sprzedaży.
- Fabryka: aktualizuje przepisy w jednym miejscu (rejestr) i podbija wersję.

## Zakres

### Profile i reguły (`registry/compliance/<profil>.yaml`)
Reguła = `{ id, category, fields[], component, severity: block|warn, legalRef, since? }`. Profil wybierany regułą: `market.countries ∋ US` ⇒ `us`; dowolny kraj UE ⇒ `eu`.

| Kategoria | Profil `us` | Profil `eu` |
|---|---|---|
| **Wszystkie** | ceny netto + „tax calculated at checkout”; all-in price, czyli obowiązkowe opłaty w cenie (CA SB 478); czas wysyłki (FTC Mail Order Rule); polityka zwrotów; prywatność CCPA/CPRA: link „Your Privacy Choices” / „Do Not Sell or Share”, obsługa sygnału GPC; prawdziwe opinie (FTC 16 CFR 465) | ceny brutto; Omnibus: najniższa cena z 30 dni przy obniżce; informacje przedumowne i 14 dni na odstąpienie; **funkcja odstąpienia od umowy** (CRD art. 11a, od 19.06.2026); zgody cookies przed tagami (RODO/ePrivacy); **bez linku do platformy ODR** (zlikwidowana 20.07.2025) |
| **Elektronika** | equipment authorization: FCC ID lub SDoC (47 CFR 2/15); Prop 65, gdy dotyczy (ostrzeżenie przed zakupem, 27 CCR 25602); gwarancja dostępna przed zakupem (Magnuson-Moss, 16 CFR 702); EnergyGuide dla TV i AGD objętych regułą (16 CFR 305); informacja o wysyłce baterii litowych | dane producenta: nazwa, adres pocztowy i elektroniczny, oraz osoba odpowiedzialna w UE, gdy producent spoza UE (GPSR art. 19); identyfikacja produktu (zdjęcie, typ, identyfikator); ostrzeżenia i informacje o bezpieczeństwie w języku rynku; CE + deklaracja zgodności (LVD/EMC/RED/RoHS, weryfikacja dystrybutora); etykieta energetyczna + karta informacyjna + EPREL dla kategorii objętych (m.in. TV/monitory, smartfony/tablety od 20.06.2025 z klasą naprawialności); piktogram i etykieta ładowarki: czy jest w zestawie, zakres mocy, USB PD (RED po 2022/2380; laptopy od 28.04.2026); WEEE: informacja o bezpłatnym odbiorze zużytego sprzętu; baterie (rozp. 2023/1542) |
| **Biżuteria** | ujawnienia FTC Jewelry Guides (16 CFR 23): próba/karat metalu, kamień naturalny / lab-grown / imitacja, obróbka kamieni | (poza zakresem showcase) |
| **Żywność** | alergeny: 9 głównych według FALCPA + FASTER Act (sezam); skład, wartości odżywcze jako tekst (dobra praktyka online); produkty łatwo psujące się: okna i ograniczenia dostawy; wyjątek CA SB 1524 dla opłat sprzedawców żywności | (poza zakresem showcase; profil zarezerwowany: rozp. 1169/2011 art. 14) |

### Model danych produktu (metapola Shopify w przestrzeni `ecomm`)
Dane zgodności to jedno metapole produktu `ecomm.compliance` (json, typ `ProductCompliance` w `storefront-kit`) oraz istniejące `ecomm.food_info` (json, `FoodInfo`). Pola reguł w rejestrze to ścieżki `<klucz metapola>.<ścieżka JSON>`, np. `compliance.manufacturer.name`, `food_info.allergens`; `[]` oznacza każdy element listy (`compliance.jewelry.stones[].origin`). Typ produktu (`productType`, w Shopify natywne pole) zawęża reguły (`productTypes` / `exceptProductTypes`).

| Pole JSON w `ecomm.compliance` | Typ | Używa |
|---|---|---|
| `manufacturer` | `{name, postalAddress, country, email, url?}` | eu.gpsr.manufacturer |
| `euResponsiblePerson` | jw. | eu.gpsr.responsible-person (gdy `manufacturer.country` spoza UE) |
| `safetyWarnings` | `string[]` (w języku rynku) | eu.gpsr.safety-warnings |
| `ceDeclarationUrl` | url | eu.ce.declaration |
| `fcc` | `{type: id\|sdoc, value}` | us.fcc.authorization |
| `prop65` | `{required, chemicals[], warningText}` | us.prop65.assessment, us.prop65.warning |
| `warrantyUrl`, `warrantySummary` | url, tekst | us.magnuson-moss.warranty |
| `energyLabelEu` | `{class, scale, labelUrl, sheetUrl, eprelId}` | eu.energy-label.* |
| `energyGuideUs` | url | us.energyguide.label |
| `charger` | `{included, minW, maxW, usbPd}` | eu.common-charger.pictogram, PRD-013 |
| `battery` | `{chemistry, wh, removable, shippingClass}` | us.lithium-shipping.battery, eu.battery.info |
| `weee` | boolean | eu.weee.take-back |
| `jewelry` | `{metal, fineness, plating?, stones:[{type, origin: natural\|lab-grown\|simulant\|cultured, treatment}]}` | us.ftc-jewelry.* |
| `food` | `{perishable, storage, deliveryNote?}` | us.mail-order.perishable |
| `productType` | tekst | dopasowanie `productTypes` (domyślnie Shopify `productType`) |

Skład, alergeny i wartości odżywcze są w `ecomm.food_info` (us.food-allergens.*, eu.food-info.*).

## Wymagania funkcjonalne
| Id | Wymaganie |
|---|---|
| FR-014-01 | Schemat profilu w `packages/registry` (Zod) i walidacja w `ecomm registry-check`. Każda reguła ma `legalRef` wskazujący wpis w `docs/reference/compliance-us-eu.md`. |
| FR-014-02 | Profile sklepu wyznacza rekomender z `market.countries` i `catalog.niche`, z uzasadnieniem (które reguły zadziałały). Profile trafiają do locka i do briefu (`docs/00-brief.md`, sekcja „Compliance”). |
| FR-014-03 | `ecomm compliance-check <katalog-produktów>` raportuje braki per produkt × rynek × reguła. Kod wyjścia ≠ 0 przy brakach `block`. |
| FR-014-04 | `scripts/import-products.ts` uruchamia tę samą walidację i odrzuca produkt z brakami `block` (raport w `out/import-report.json`). |
| FR-014-05 | Storefront: komponenty `<ComplianceSection rule=…>` renderowane według profilu **aktywnego rynku** (Markets): `ManufacturerInfo`, `SafetyWarnings`, `EnergyLabelEU` (strzałka z klasą przy cenie + link do karty i etykiety), `EnergyGuideUS`, `ChargerPictogram`, `FccInfo`, `Prop65Warning`, `WarrantyLink`, `JewelryDisclosure`, `AllergenList`, `NutritionFacts`. Każdy z alternatywą tekstową (PRD-015). |
| FR-014-06 | Prezentacja ceny według rynku: `us` → netto + „plus applicable tax”; `eu` → brutto + Omnibus (komponent istniejący). Obowiązkowe opłaty (np. service fee) wliczone w cenę pokazywaną (SB 478). |
| FR-014-07 | Prywatność US: link „Your Privacy Choices” w stopce, honorowanie `Sec-GPC: 1` / `navigator.globalPrivacyControl` jako sprzeciwu wobec sprzedaży/udostępniania (brak tagów reklamowych). UE: baner zgód przed tagami (istniejący moduł `legal.consent-mode`). |
| FR-014-08 | Strony prawne generowane z szablonów per rynek (`docs`-gen + `content/legal/<rynek>/`): Terms, Privacy, Returns, Shipping, Warranty (US); Regulamin/Terms, Withdrawal (formularz + funkcja odstąpienia), Privacy (UE). Treść jako szablon do uzupełnienia przez prawnika, oznaczona „draft”. |
| FR-014-09 | Opinie (capability `reviews`): brak filtrowania opinii negatywnych, oznaczenie „Verified buyer” wyłącznie przy powiązaniu z zamówieniem, brak opinii pracowników bez ujawnienia relacji (16 CFR 465). Polityka opisana w `docs/compliance/reviews-policy.md`. |
| FR-014-10 | Macierz zgodności generowana do `docs/compliance/matrix.md` repo sklepu: rynek × kategoria × reguła × komponent × status danych. To źródło tabeli w README (FR-012-09). |

## Wymagania niefunkcjonalne
| Id | Wymaganie |
|---|---|
| NFR-014-01 | Determinizm: profile i reguły to dane wersjonowane w rejestrze. Ten sam manifest + rejestr daje te same profile i tę samą macierz (snapshot). |
| NFR-014-02 | Komponenty zgodności nie zwiększają LCP. Etykiety i karty jako lazy obrazy/PDF z wymiarami. |
| NFR-014-03 | Każda reguła ma test: produkt z kompletem danych przechodzi, a bez pola `block` jest odrzucany. |

## Kryteria akceptacji
- `fixtures/manifests/showcase-electronics.yaml` → profile `us` + `eu` w locku. Macierz zgodności w snapshotcie.
- Katalog testowy elektroniki: produkt bez `manufacturer` przechodzi dla rynku US, a dla UE jest odrzucany przez import (`block`, `eu.gpsr.manufacturer`).
- E2E: przełączenie rynku US → UE na karcie słuchawek zmienia sekcje (FCC/Prop 65/Warranty → Manufacturer/CE/Charger) i format ceny (netto → brutto + Omnibus).
- E2E (US): przy `navigator.globalPrivacyControl = true` żaden tag reklamowy nie jest ładowany.

## Poza zakresem
Obliczanie podatków (Shopify Tax), rejestracja produktów w EPREL, certyfikacja produktów, treść prawna dokumentów (tylko szablony).

## Zależności
ADR-010, PRD-002 (rejestr, rekomender), PRD-009 (import), PRD-011 (komponenty), PRD-015.

## Otwarte
- Czy obowiązek piktogramu ładowarki obejmuje ofertę online, czy tylko opakowanie? (status: do weryfikacji, na razie pokazujemy jako `warn`).
- EnergyGuide online: zweryfikować aktualne brzmienie 16 CFR 305.20 dla sprzedaży internetowej.
- Mikroprzedsiębiorcy a EAA: wyłączenie dotyczy usług, ale showcase i tak spełnia WCAG 2.2 AA.
