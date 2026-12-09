# Katalog przepisów US i UE dla sklepów (stan na 2026-12-09)

> To nie jest porada prawna, tylko lista źródeł dla profili `registry/compliance/` (PRD-014, ADR-010). Kolumna „Weryfikacja”: **✔ źródło** = sprawdzone w źródle pierwotnym lub oficjalnym w trakcie pisania; **~ wtórne** = potwierdzone w opracowaniach (kancelarie, izby), wymaga lektury aktu; **? do sprawdzenia** = wiedza ogólna, nie zweryfikowana. Przed produkcją każdy wpis weryfikuje prawnik.

## UE

| Id (`legalRef`) | Przepis | Co oznacza dla sklepu | Od | Weryfikacja |
|---|---|---|---|---|
| `eu.eaa` | Dyrektywa 2019/882 (EAA); PL: ustawa z 26.04.2024, Dz.U. 2024 poz. 731 | usługi e-commerce dostępne (EN 301 549 → WCAG 2.1 AA); informacja o dostępności; mikroprzedsiębiorcy usługowi wyłączeni (zakres wyłączenia — patrz źródła) | 28.06.2025 | ~ wtórne ([gov.pl](https://www.gov.pl/web/dostepnosc-cyfrowa/polski-akt-o-dostepnosci--uslugi-handlu-elektronicznego), [PARP](https://www.parp.gov.pl/component/content/article/88869:opublikowano-polski-akt-o-dostepnosci)) |
| `eu.odr-removed` | Rozp. 2024/3228 uchylające rozp. 524/2013 (ODR) | **usunąć** link do platformy ODR z regulaminu i stopki | 20.07.2025 | ✔ źródło ([EUR-Lex](https://eur-lex.europa.eu/eli/reg/2024/3228)) |
| `eu.gpsr` | Rozp. 2023/988 (GPSR), art. 19 | oferta online: producent (nazwa, adres pocztowy i elektroniczny), osoba odpowiedzialna w UE, identyfikacja produktu ze zdjęciem, ostrzeżenia w języku rynku | 13.12.2024 | ? do sprawdzenia (treść art. 19) |
| `eu.energy-label` | Rozp. 2017/1369 + delegowane (m.in. 2019/2013 wyświetlacze, 2023/1669 smartfony/tablety) | etykieta (online: strzałka z klasą przy cenie) + karta informacyjna; smartfony: klasa naprawialności, trwałość baterii, odporność | 20.06.2025 (smartfony) | ✔ źródło ([Komisja Europejska](https://energy-efficient-products.ec.europa.eu/product-list/smartphones-and-tablets_en)); zasady prezentacji online ~ wtórne ([WKO](https://www.wko.at/sbg/handel/elektrohandel/oekodesign-labelling-smartphonestablets.pdf)) |
| `eu.common-charger` | Dyrektywa 2022/2380 (zmiana RED 2014/53) | USB-C; piktogram „ładowarka w zestawie / nie”; etykieta z zakresem mocy i USB PD | 28.12.2024; laptopy 28.04.2026 | ✔ źródło ([Komisja Europejska](https://single-market-economy.ec.europa.eu/sectors/electrical-and-electronic-engineering-industries-eei/radio-equipment-directive-red/one-common-charging-solution-all_en)); obowiązek prezentacji online ? do sprawdzenia |
| `eu.ce` | LVD 2014/35, EMC 2014/30, RED 2014/53, RoHS 2011/65 | dystrybutor sprawdza CE i deklarację zgodności przed sprzedażą | — | ? do sprawdzenia |
| `eu.weee` | Dyrektywa 2012/19; PL: ustawa o ZSEE | informacja o bezpłatnym odbiorze zużytego sprzętu (1:1, także przy dostawie) | — | ? do sprawdzenia |
| `eu.battery` | Rozp. 2023/1542 | oznakowanie, informacja o zbiórce baterii | etapami od 2024 | ? do sprawdzenia |
| `eu.omnibus` | Dyrektywa 2019/2161 (zmiana 98/6) | najniższa cena z 30 dni przy obniżce | 2022 (PL) | moduł `legal.omnibus` (istniejący) |
| `eu.eprivacy` | Dyrektywa 2002/58 (ePrivacy), art. 5 ust. 3 + RODO 2016/679 (zgoda); PL: Prawo komunikacji elektronicznej | zgoda przed zapisem cookies i uruchomieniem tagów analitycznych/marketingowych (poza niezbędnymi); odmowa równie łatwa jak zgoda | — | ? do sprawdzenia (moduł `legal.consent-mode`) |
| `eu.withdrawal-button` | Dyrektywa 2023/2673, nowy art. 11a dyrektywy 2011/83 | „funkcja odstąpienia” w interfejsie online | 19.06.2026 | ? do sprawdzenia (zakres i transpozycja PL) |
| `eu.repair` | Dyrektywa 2024/1799 (prawo do naprawy) | głównie obowiązki producentów; informacja dla konsumenta | transpozycja do 31.07.2026 | ? do sprawdzenia |
| `eu.food-info` | Rozp. 1169/2011 art. 14 | obowiązkowe informacje o żywności przed zakupem w sprzedaży na odległość | — | ? do sprawdzenia (poza showcase) |

## USA

| Id (`legalRef`) | Przepis | Co oznacza dla sklepu | Od | Weryfikacja |
|---|---|---|---|---|
| `us.ada` | ADA Title III (brak rozporządzenia technicznego dla stron prywatnych) | WCAG 2.1 AA jako faktyczny standard w sądach; 3 117 pozwów o strony w 2025 r. | — | ~ wtórne ([ABA](https://www.americanbar.org/groups/business_law/resources/business-law-today/2025-august/digital-accessibility-under-title-iii-ada/), [Level Access](https://www.levelaccess.com/blog/web-accessibility-lawsuits)) |
| `us.ftc-reviews` | 16 CFR 465 (Consumer Reviews and Testimonials Rule) | zakaz fałszywych opinii (także AI), tłumienia negatywnych, nieujawnionych opinii pracowników | 21.10.2024 | ✔ źródło ([Federal Register](https://www.federalregister.gov/documents/2024/08/22/2024-18519/trade-regulation-rule-on-the-use-of-consumer-reviews-and-testimonials), [FTC Q&A](https://www.ftc.gov/business-guidance/resources/consumer-reviews-testimonials-rule-questions-answers)) |
| `us.ca-sb478` | Kalifornia SB 478 (Honest Pricing Law), Civ. Code §1770 | cena pokazywana zawiera wszystkie obowiązkowe opłaty (poza podatkami i wysyłką); wyjątek dla żywności (SB 1524) | 01.07.2024 | ✔ źródło ([CA AG](https://oag.ca.gov/hiddenfees)) |
| `us.energyguide` | 16 CFR 305 (Energy Labeling Rule) | etykieta EnergyGuide dla objętych AGD i TV, także w ofercie online | — | ~ wtórne ([Federal Register 2013](https://www.federalregister.gov/documents/2013/01/10/2013-00116/energy-labeling-rule)); brzmienie §305.20 ? do sprawdzenia |
| `us.fcc` | 47 CFR Part 2 (§2.803) i Part 15 | urządzenia RF autoryzowane przed wprowadzeniem do obrotu (FCC ID / SDoC) | — | ? do sprawdzenia |
| `us.prop65` | Kalifornia Prop 65, 27 CCR 25600 i nast. | ostrzeżenie przed zakupem online (na karcie produktu lub wyraźnym linkiem) | — | ? do sprawdzenia |
| `us.magnuson-moss` | Magnuson-Moss Warranty Act, 16 CFR 702 (Pre-Sale Availability) | treść gwarancji dostępna przed zakupem | — | ? do sprawdzenia |
| `us.mail-order` | 16 CFR 435 (Mail, Internet, or Telephone Order Merchandise Rule) | wysyłka w deklarowanym czasie lub w 30 dni; powiadomienie o opóźnieniu z opcją anulowania | — | ? do sprawdzenia |
| `us.ccpa` | CCPA/CPRA (Kalifornia) + stanowe ustawy o prywatności | link „Do Not Sell or Share” / „Your Privacy Choices”; honorowanie GPC | — | ? do sprawdzenia |
| `us.ftc-jewelry` | 16 CFR 23 (Jewelry Guides) | ujawnienie próby metalu, lab-grown/imitacji, obróbki kamieni | — | ? do sprawdzenia |
| `us.food-allergens` | FALCPA + FASTER Act (sezam jako 9. alergen) | alergeny na etykiecie; online: dobra praktyka | 01.01.2023 (sezam) | ? do sprawdzenia |
| `us.sales-tax` | South Dakota v. Wayfair (2018), economic nexus | podatek stanowy liczony przy checkoutcie (Shopify Tax) | — | ? do sprawdzenia |
| `us.lithium-shipping` | 49 CFR (DOT/PHMSA) | ograniczenia wysyłki baterii litowych | — | ? do sprawdzenia |

## Zasada utrzymania
Zmiana wpisu oznacza zmianę profilu w `registry/compliance/`, bump `registryVersion` i aktualizację snapshotów (zasada 4). Pozycje „? do sprawdzenia” muszą przejść do „✔” przed wydaniem showcase, w ramach zadania w task-managerze.
