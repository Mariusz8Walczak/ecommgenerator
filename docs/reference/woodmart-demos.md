# Katalog dem WoodMart (prebuilt websites) → presety `atelier`

> Dokument referencyjny (ADR-006, PRD-011). Opisuje **wzorce UX/layoutu** dem płatnego motywu WoodMart — własnymi słowami.
> Nie zawiera i nie może zawierać kodu, grafik, zdjęć, tekstów z dem ani nazwy WoodMart w naszych szablonach. Nasze presety mają własne nazwy.

Stan na: 2026-12-08 · WoodMart 8.6.8 (paczka ThemeForest użytkownika)

## Źródła

- Lista 100 dem (Showing 100 of 100): https://woodmarttheme.com/prebuilt-websites/ (dawna domena `woodmart.xtemos.com` przekierowuje na `woodmarttheme.com`; dema na żywo nadal pod `https://woodmart.xtemos.com/...`).
- Strony szczegółów dem `https://woodmarttheme.com/prebuilt-websites/<slug>/` — przeczytane dla 26 dem (oznaczone ✔ w kolumnie „Źródło opisu”).
- Paczka motywu: `woodmart/inc/configs/versions.php` (100 wersji do importu, kategorie producenta, podstrony importowane częściowo) — zgodne 1:1 z listą na stronie.
- Dla dem bez ✔ cechy layoutu są **wnioskowane z nazwy, kategorii producenta i listy podstron** — do weryfikacji przy imporcie (zadania „Reference capture”).

## Co dostajemy z licencją

- Wszystkie 100 dem są w cenie licencji motywu (import jednym kliknięciem po aktywacji kodu zakupu); producent deklaruje, że nie usuwa starszych dem.
- Każde demo w wersjach na Gutenberg, Elementor i WPBakery. WPBakery i Slider Revolution są w paczce (`Plugins/`), Elementor z wordpress.org.
- Wbudowane (bez dodatkowych wtyczek wg producenta): filtry AJAX, próbki wariantów, mega menu, lista życzeń, wyszukiwarka na żywo, szybki podgląd, porównywarka, „kupowane razem”, porzucone koszyki, powiadomienia o dostępności, tabele rozmiarów, darmowe prezenty.
- **Marketplace / Marketplace 2 / Megamarket** to tylko wygląd — producent nie wymienia wtyczki multivendor (Dokan/WCFM); prawdziwy marketplace wielu sprzedawców wymagałby osobnego rozwiązania.
- 16 dem to strony usługowe/firmowe (klaster K), a 10 to warianty układu dema bazowego (klaster L) — nie są osobnymi branżami sklepów.

## Klastry (podsumowanie)

| Klaster | Rodzina presetów (nasza nazwa) | Liczba dem | Wspólny układ | Branże |
|---|---|---|---|---|
| A — Showroom wnętrz | `hearth` | 6 | Duże zdjęcia aranżacji, hero na całą szerokość, kafle kategorii pokojów/typów mebli, lookbook z punktami produktów, karta produktu z drugim zdjęciem na hover, PDP z dużą galerią i wariantami materiału/koloru. | Meble i wnętrza sprzedaje się obrazem aranżacji i skalą produktu; klient porównuje materiały i kolory, więc liczy się galeria, próbki i lookbook. |
| B — Moda i odzież | `thread` | 11 | Hero/slider kampanii, karuzele nowości i bestsellerów, karta produktu z próbkami kolorów i drugim zdjęciem, filtry rozmiar/kolor/cena, PDP z tabelą rozmiarów, próbkami i przyklejonym „Dodaj do koszyka”. | W modzie decyzję blokuje rozmiar i kolor: próbki na liście, tabela rozmiarów i szybki wybór wariantu zmniejszają zwroty; strona główna żyje kampaniami sezonowymi. |
| C — Butik premium i uroda | `lumen` | 7 | Edytorialny layout z dużą ilością światła, spokojny interfejs, duże zdjęcia detalu, kolekcje, wybór odcienia/wariantu obrazkowego, długie strony produktu z opowieścią. | Produkty małe i drogie (biżuteria, zegarki, perfumy, kosmetyki) potrzebują zaufania i atmosfery: zdjęcie detalu, kolekcje, odcienie/nuty zamiast gęstej siatki. |
| D — Technika i specyfikacje | `circuit` | 14 | Pasek kategorii/działów w nagłówku, wyszukiwarka z podpowiedziami, gęsta siatka, filtry po parametrach, PDP z tabelą specyfikacji, porównywarką i „kup razem”. | Elektronika, narzędzia i sprzęt kupuje się parametrami: klient filtruje po specyfikacji, porównuje modele i dokupuje akcesoria. |
| E — Megastore i marketplace | `bazaar` | 10 | Pionowe menu działów + mega menu, sekcje promocji z odliczaniem, wiele karuzel produktów, marki, gęsta siatka 5 kolumn, kilka wariantów listingu, strony promocji/sklepów/śledzenia zamówienia. | Szeroki katalog z wielu działów wymaga mocnej nawigacji, filtrów i miejsc na promocje — konwersję robi ekspozycja okazji, nie atmosfera. |
| F — Żywność i świeże produkty | `harvest` | 12 | Kategorie z ikonami, szybkie dodawanie do koszyka z listy (ilość), promocje tygodnia, informacja o dostawie/strefach, lokalizacje sklepów, sekcje sezonowe. | Spożywka i kwiaty to częste, powtarzalne zakupy: liczy się szybkie dodanie z listy, jasna informacja o dostawie i promocje, a nie długa strona produktu. |
| G — Marka rzemieślnicza | `kiln` | 3 | Strona główna jako opowieść o twórcy, mały katalog, duże zdjęcia procesu, strona „o mnie/o pracowni”, zapisy na warsztaty/zajęcia. | Małe pracownie sprzedają historią i ręczną robotą — cena jest uzasadniona procesem, więc treść o twórcy jest częścią produktu. |
| H — Katalog tytułów | `shelf` | 6 | Nawigacja po gatunku/autorze/platformie, okładka jako zdjęcie produktu, rekomendacje, listy „nowości/bestsellery”, warianty formatu (wydanie, nośnik). | Książki, płyty, gry i zabawki wybiera się po gatunku, twórcy lub wieku/platformie; okładka zastępuje zdjęcie produktu, a rekomendacje napędzają odkrywanie. |
| I — Zdrowie i apteka | `remedy` | 2 | Czytelna, rzeczowa karta produktu (skład, dawkowanie, ostrzeżenia), strony składników i ekspertów, zaufanie (certyfikaty), filtry po dolegliwości/formie. | W suplementach i aptece dokładność informacji jest ważniejsza niż klimat; klient szuka składu, dawkowania i wiarygodności. |
| J — Landing jednego produktu | `solo` | 3 | Jednostronicowy landing: hero produktu, sekcje cech z grafiką, opinie, FAQ, jeden wariant zakupu i CTA powtarzane w sekcjach. | Marka z jednym produktem (gadżet, aplikacja, but) sprzedaje argumentami na jednej stronie; katalog i filtry są zbędne. |
| K — Usługi i strony firmowe | `studio` | 16 | Strony firmowe/usługowe (kancelaria, serwis, agencja, szkoła, nieruchomości) z ofertą, zespołem, cennikiem, rezerwacją kontaktu; sklep pomocniczy lub brak sklepu. | To nie są sklepy w ścisłym sensie — przydają się jako wzorce stron treści (o nas, zespół, cennik, kontakt) dla naszych sklepów. |
| L — Warianty układu bazowego | `frame` | 10 | Warianty tej samej bazy: boxed, RTL, siatka, parallax, nieskończone przewijanie, lookbook, kategorie, landing, slider shaderowy. | To nie branże, tylko opcje layoutu — dla nas przełączniki w tokenach i kompozycji strony (boxed, RTL, infinite scroll, gęstość siatki). |

## Demo po demie

Kolumny: nazwa dema (WoodMart) · demo na żywo · cechy układu · branże · dlaczego · nasz preset · źródło opisu (✔ = strona szczegółów producenta, ~ = wnioskowane).

### Klaster A — Showroom wnętrz (`hearth`)

Wspólne: Duże zdjęcia aranżacji, hero na całą szerokość, kafle kategorii pokojów/typów mebli, lookbook z punktami produktów, karta produktu z drugim zdjęciem na hover, PDP z dużą galerią i wariantami materiału/koloru.

| Demo | Na żywo | Cechy układu | Branże | Dlaczego | Nasz preset | Źródło |
|---|---|---|---|---|---|---|
| Default (WoodMart Main) | [link](https://woodmart.xtemos.com/home/) | Bazowe demo motywu: sklep meblowy w standardowych układach; strony: sklep, produkt, koszyk, checkout, blog, FAQ, kontakt, o nas. | meble, wyposażenie wnętrz, oświetlenie, dekoracje | Najbardziej uniwersalny wzorzec — standardowe układy bez niszowej stylizacji, dobry punkt startu każdego sklepu z produktami do domu. | `hearth-classic` ⭐ | ✔ |
| Furniture 2 | [link](https://woodmart.xtemos.com/furniture2/) | Meble w skali dużego sklepu (łóżka, oświetlenie, przechowywanie, dekor), nawigacja megastore; strony: karty podarunkowe, salony (showrooms). | sieci meblowe, home & living, salony z ekspozycją | Szeroki asortyment domowy + salony stacjonarne: mega menu działów i strona salonów prowadzą klienta online→offline. | `hearth-store` | ✔ |
| Furniture | [link](https://woodmart.xtemos.com/demo-furniture/demo/furniture/) | Starsze demo meblowe; w paczce dodatkowo strona „maintenance” (tryb prac). | producenci mebli, stolarnie, meble designerskie | Mniejszy katalog mebli z naciskiem na zdjęcia aranżacji. | `hearth-loft` | ~ |
| Decor | [link](https://woodmart.xtemos.com/demo-decor/demo/decor/) | Kategoria producenta: Furniture; dekoracje i dodatki. | dekoracje, tekstylia domowe, dodatki | Dodatki kupuje się impulsowo z inspiracji — lookbook i karuzele pasują lepiej niż filtry. | `hearth-decor` | ~ |
| Minimalism | [link](https://woodmart.xtemos.com/demo-minimalism/demo/minimalism/) | Kategorie producenta: Furniture, Fashion; oszczędny, minimalistyczny układ. | design skandynawski, mała marka wnętrzarska lub modowa | Minimalizm eksponuje pojedyncze produkty premium; pasuje do małych katalogów. | `hearth-pure` | ~ |
| Dark | [link](https://woodmart.xtemos.com/demo-dark/?opt=dark) | Ciemny wariant sklepu wnętrzarskiego (kategoria Furniture). | oświetlenie, design premium, marki o ciemnej identyfikacji | Ciemne tło podbija zdjęcia lamp i produktów premium; dla nas to wariant tokenów (dark mode). | `hearth-night` | ~ |

### Klaster B — Moda i odzież (`thread`)

Wspólne: Hero/slider kampanii, karuzele nowości i bestsellerów, karta produktu z próbkami kolorów i drugim zdjęciem, filtry rozmiar/kolor/cena, PDP z tabelą rozmiarów, próbkami i przyklejonym „Dodaj do koszyka”.

| Demo | Na żywo | Cechy układu | Branże | Dlaczego | Nasz preset | Źródło |
|---|---|---|---|---|---|---|
| Fashion 2 | [link](https://woodmart.xtemos.com/fashion-2/) | Sklep odzieżowy prowadzony kampaniami: slider na całą szerokość na górze, strona główna pod miesięczne akcje; dwa warianty listingu, strona obsługi klienta. | odzież damska/męska, marki modowe z sezonowymi kolekcjami | Kampanie i kolekcje napędzają ruch; slider + sekcje kolekcji + próbki kolorów to rdzeń sprzedaży mody. | `thread-campaign` ⭐ | ✔ |
| Fashion | [link](https://woodmart.xtemos.com/demo-fashion/demo/fashion/) | Klasyczne demo modowe (kategoria Fashion). | odzież, multibrand fashion | Standardowy sklep modowy: filtry rozmiar/kolor, tabela rozmiarów. | `thread-classic` | ~ |
| Fashion Color | [link](https://woodmart.xtemos.com/demo-fashion-colored/demo/fashion-colored/) | Kolorowy wariant mody; w paczce strona „maintenance”. | moda młodzieżowa, streetwear | Żywa kolorystyka marki — dla nas wariant tokenów nad tym samym układem. | `thread-colour` | ~ |
| Fashion Flat | [link](https://woodmart.xtemos.com/demo-fashion-flat/demo/flat/) | Płaska, graficzna estetyka (kategoria Fashion). | moda casual, marki D2C | Prosta grafika i płaskie karty — szybkie strony, dobre dla mobile-first D2C. | `thread-flat` | ~ |
| Fashion Minimalism | [link](https://woodmart.xtemos.com/demo-fashion-minimalism/demo/fashion-minimalism/) | Minimalistyczna moda (kategoria Fashion). | moda premium, butiki | Dużo światła i duże zdjęcia — produkt i krój ważniejsze niż promocje. | `thread-mono` | ~ |
| Shoes | [link](https://woodmart.xtemos.com/demo-shoes/demo/shoes/) | Sklep obuwniczy (kategoria Fashion). | obuwie | Rozmiar i kolor to kluczowe filtry; tabela rozmiarów i próbki ograniczają zwroty. | `thread-step` | ~ |
| Lingerie | [link](https://woodmart.xtemos.com/demo-lingerie/demo/lingerie/) | Bielizna (kategoria Fashion). | bielizna, stroje kąpielowe | Złożone rozmiarówki (obwód/miseczka) — tabela rozmiarów i dyskretna, estetyczna prezentacja. | `thread-intimate` | ~ |
| Kids | [link](https://woodmart.xtemos.com/kids/) | Sklep dziecięcy nawigowany najpierw po przedziale wieku. | odzież i akcesoria dziecięce, prezenty | Rodzic kupuje według wieku dziecka — nawigacja po wieku zamiast po typie produktu. | `thread-little` | ✔ |
| Merchandise | [link](https://woodmart.xtemos.com/merchandise/) | Merch: odzież z nadrukiem i akcesoria wokół marki, zespołu lub gry; konto, logowanie, reset hasła. | merch zespołów, twórców, gier, marek | Fani kupują tożsamość marki — prosty katalog, warianty rozmiaru, mocny branding. | `thread-merch` | ✔ |
| T-shirts | [link](https://woodmart.xtemos.com/t-shirts-prints/) | Drukarnia koszulek: grafika i opcje nadruku są zamówieniem; blog. | print on demand, nadruki, odzież personalizowana | Klient wybiera wzór i opcje druku — wariant „grafika” ważniejszy niż zdjęcie modela. | `thread-print` | ✔ |
| Sport | [link](https://woodmart.xtemos.com/demo-sport/demo/sport/) | Sklep sportowy (brak kategorii producenta). | odzież i sprzęt sportowy | Łączy rozmiarówki odzieży z parametrami sprzętu. | `thread-active` | ~ |

### Klaster C — Butik premium i uroda (`lumen`)

Wspólne: Edytorialny layout z dużą ilością światła, spokojny interfejs, duże zdjęcia detalu, kolekcje, wybór odcienia/wariantu obrazkowego, długie strony produktu z opowieścią.

| Demo | Na żywo | Cechy układu | Branże | Dlaczego | Nasz preset | Źródło |
|---|---|---|---|---|---|---|
| Jewellery 2 | [link](https://woodmart.xtemos.com/jewellery-2/) | Edytorialny sklep jubilerski: zdjęcia dostają przestrzeń, interfejs jest cichy, długie strony małych produktów; kolekcje, salony. | biżuteria, złotnictwo, marki luksusowe | Mały, drogi produkt potrzebuje detalu i zaufania — przestrzeń, kolekcje i salony stacjonarne. | `lumen-editorial` ⭐ | ✔ |
| Jewellery | [link](https://woodmart.xtemos.com/demo-jewellery/demo/jewellery/) | Starsze demo jubilerskie (kategoria Fashion). | biżuteria, srebro, rękodzieło jubilerskie | Galeria z zoomem i warianty kruszcu/rozmiaru pierścionka. | `lumen-classic` | ~ |
| Watches | [link](https://woodmart.xtemos.com/demo-watches/demo/watch/) | Zegarki (kategoria Fashion). | zegarki, akcesoria premium | Detal i specyfikacja (mechanizm, koperta) — łączy klimat premium z tabelą parametrów. | `lumen-time` | ~ |
| Glasses | [link](https://woodmart.xtemos.com/demo-glasses/demo/glasses/) | Okulary (kategoria Fashion). | optyka, okulary przeciwsłoneczne | Kształt oprawek i kolor — próbki obrazkowe i filtry po kształcie. | `lumen-optic` | ~ |
| Perfumes | [link](https://woodmart.xtemos.com/perfumes/) | Perfumeria z katalogiem ułożonym według rodziny zapachowej i nut, nie zdjęć; strona „fragrances”. | perfumy, kosmetyki zapachowe, świece | Zapachu nie widać — nawigacja po nutach i rodzinach zastępuje zdjęcie. | `lumen-scent` | ✔ |
| Makeup | [link](https://woodmart.xtemos.com/makeup/) | Kosmetyki kolorowe zależne od wyboru odcienia. | makijaż, kosmetyki kolorowe | Klient wybiera odcień — próbki kolorów są ważniejsze niż zdjęcie opakowania. | `lumen-shade` | ✔ |
| Cosmetics | [link](https://woodmart.xtemos.com/demo-cosmetics/demo/cosmetics/) | Kosmetyki (kategoria Fashion). | pielęgnacja, kosmetyki naturalne | Skład i efekt — zakładki z opisem, sposobem użycia i składem. | `lumen-care` | ~ |

### Klaster D — Technika i specyfikacje (`circuit`)

Wspólne: Pasek kategorii/działów w nagłówku, wyszukiwarka z podpowiedziami, gęsta siatka, filtry po parametrach, PDP z tabelą specyfikacji, porównywarką i „kup razem”.

| Demo | Na żywo | Cechy układu | Branże | Dlaczego | Nasz preset | Źródło |
|---|---|---|---|---|---|---|
| Electronics 3 | [link](https://woodmart.xtemos.com/electronics-3/) | Elektronika w skali marketplace: więcej produktów, marek i działów na ekranie; dwa warianty karty produktu. | elektronika użytkowa, RTV/AGD, komputery | Duże katalogi parametryczne — gęstość, marki i działy na ekranie skracają drogę do produktu. | `circuit-spec` ⭐ | ✔ |
| Electronics | [link](https://woodmart.xtemos.com/demo-electronics/demo/electronics/) | Starsze demo elektroniki (kategoria Electronics). | elektronika, gadżety | Klasyczny układ z działami i specyfikacją. | `circuit-classic` | ~ |
| Electronics 2 | [link](https://woodmart.xtemos.com/demo-electronics-2/demo/electronics-2/) | Drugie starsze demo elektroniki. | elektronika, komponenty | Wariant układu dla mniejszego katalogu elektroniki. | `circuit-compact` | ~ |
| Digital | [link](https://woodmart.xtemos.com/demo-digitals/demo/digitals/) | Elektronika/produkty cyfrowe (kategoria Electronics). | gadżety, produkty cyfrowe, oprogramowanie | Produkty cyfrowe i gadżety — prosty katalog z parametrami. | `circuit-digital` | ~ |
| Keyboards | [link](https://woodmart.xtemos.com/keyboards/) | Wąski sklep akcesoriów sterowany specyfikacją (przełączniki, układy, materiały); specyfikacja w miejscu tekstu marketingowego. | klawiatury, peryferia, sprzęt dla graczy, niszowa elektronika | Entuzjaści porównują parametry — tabela specyfikacji wyżej niż opis. | `circuit-niche` | ✔ |
| Accessories | [link](https://woodmart.xtemos.com/accessories/) | Akcesoria do urządzeń: prawie wszystko kupowane pod konkretny telefon/zegarek/laptop; trzy warianty listingu, FAQ, wysyłka, śledzenie zamówienia. | akcesoria GSM, etui, ładowarki, wearables | Kompatybilność to główny filtr — wybór „pod model” urządzenia. | `circuit-fit` | ✔ |
| Tools | [link](https://woodmart.xtemos.com/demo-tools/demo/tools/) | Narzędzia (kategoria Electronics). | narzędzia, elektronarzędzia | Parametry (moc, zasilanie) i porównywanie modeli. | `circuit-tools` | ~ |
| Hardware | [link](https://woodmart.xtemos.com/demo-hardware/?opt=hardware) | Sprzęt/hardware (kategoria Electronics). | budowlanka, hydraulika, artykuły techniczne | Duże katalogi części — filtry po parametrach i szybkie wyszukiwanie po kodzie. | `circuit-build` | ~ |
| EDC | [link](https://woodmart.xtemos.com/edc/) | Sprzęt EDC dla kupujących porównujących stal, wagę i wymiary; kolekcje, dwa warianty karty. | noże, latarki, outdoor, narzędzia EDC | Klient porównuje materiał i wymiary — specyfikacja i porównywarka. | `circuit-gear` | ✔ |
| Smart Home | [link](https://woodmart.xtemos.com/demo-smart-home/demo/smart-home/) | Inteligentny dom (kategorie Electronics, Landing). | smart home, automatyka domowa | Kompatybilność ekosystemów i zestawy — sekcje cech + kup razem. | `circuit-home` | ~ |
| Alternative Energy | [link](https://woodmart.xtemos.com/demo-alternative-energy/demo/alternative-energy/) | Energia odnawialna (kategorie Electronics, Corporate). | fotowoltaika, pompy ciepła, instalacje | Produkt + usługa montażu — specyfikacje i formularz kontaktu/wyceny. | `circuit-energy` | ~ |
| Bikes | [link](https://woodmart.xtemos.com/demo-bikes/demo/bikes/) | Rowery (brak kategorii producenta). | rowery, e-bike, części | Rozmiar ramy + specyfikacja osprzętu — tabela parametrów i dobór rozmiaru. | `circuit-ride` | ~ |
| Motorcycle | [link](https://woodmart.xtemos.com/demo-motorcycle/demo/motorcycle/) | Motocykle/akcesoria (brak kategorii producenta). | części i akcesoria motocyklowe | Części dobierane pod model pojazdu — filtr kompatybilności. | `circuit-moto` | ~ |
| Camping | [link](https://woodmart.xtemos.com/demo-camping/demo/camping/) | Camping/outdoor (brak kategorii producenta). | sprzęt turystyczny, outdoor | Parametry (waga, wodoodporność) i zestawy. | `circuit-outdoor` | ~ |

### Klaster E — Megastore i marketplace (`bazaar`)

Wspólne: Pionowe menu działów + mega menu, sekcje promocji z odliczaniem, wiele karuzel produktów, marki, gęsta siatka 5 kolumn, kilka wariantów listingu, strony promocji/sklepów/śledzenia zamówienia.

| Demo | Na żywo | Cechy układu | Branże | Dlaczego | Nasz preset | Źródło |
|---|---|---|---|---|---|---|
| Megamarket | [link](https://woodmart.xtemos.com/megamarket/) | Sklep zbudowany na szerokość: tysiące produktów z niepowiązanych działów, nawigacja, filtry i promocje robią robotę; trzy warianty listingu, usługi, śledzenie zamówienia. | hipermarkety online, sklepy wielobranżowe, budowlane | Gdy katalog jest bardzo szeroki, sprzedaje nawigacja i ekspozycja okazji. | `bazaar-mega` | ✔ |
| Mega Electronics | [link](https://woodmart.xtemos.com/mega-electronics/) | Megastore elektroniki (telefony, AGD, komputery, audio), każdy dział jak osobny sklep; promocje, wydarzenia zakupowe, sklepy stacjonarne, outlet. | sieci RTV/AGD, duże sklepy elektroniczne | Działy jako sklepy w sklepie + promocje i sklepy stacjonarne (click & collect). | `bazaar-tech` | ✔ |
| Marketplace 2 | [link](https://woodmart.xtemos.com/marketplace2/) | Marketplace urządzeń: gęstsza siatka i więcej sekcji okazji; strony partnerów, „pracuj z nami”, FAQ, śledzenie zamówienia. Producent nie wymienia wtyczki multivendor — sam motyw nie robi marketplace’u wielu sprzedawców. | marketplace elektroniki, sklepy z wieloma markami | Okazje i gęstość ekspozycji; dla prawdziwego multivendor potrzebny osobny backend. | `bazaar-devices` | ✔ |
| Marketplace | [link](https://woodmart.xtemos.com/demo-marketplace/demo/marketplace/) | Starszy marketplace (kategorie: Electronics, Furniture, Fashion, Mega Store). | sklepy wielobranżowe, marketplace | Wiele branż w jednym sklepie — pionowe menu działów. | `bazaar-multi` | ~ |
| Retail | [link](https://woodmart.xtemos.com/demo-retail/demo/retail/) | Retail (kategorie Electronics, Mega Store). | sieci handlowe, retail | Klasyczny układ sieci handlowej z promocjami. | `bazaar-retail` | ~ |
| Retail 2 | [link](https://woodmart.xtemos.com/demo-retail-2/demo/retail-2/) | Drugi wariant retail. | sieci handlowe | Wariant gęstszej ekspozycji. | `bazaar-retail-dense` | ~ |
| Black Friday | [link](https://woodmart.xtemos.com/demo-black-friday/demo/black-friday/) | Akcyjny wariant pod wyprzedaże (kategorie Electronics, Mega Store). | sklepy w okresie wyprzedaży, outlety | Odliczanie, rabaty i baner akcji — dla nas sezonowy wariant tokenów + sekcji. | `bazaar-deals` | ~ |
| Christmas 2 | [link](https://woodmart.xtemos.com/christmas-2/) | Świąteczny megastore: sekcje działów zamiast jednej siatki prezentów; portfolio. | prezenty, dekoracje świąteczne, sklepy sezonowe | Sezonowy szczyt — działy i prezentowniki pomagają w dużym ruchu. | `bazaar-season` | ✔ |
| Christmas | [link](https://woodmart.xtemos.com/demo-christmas/demo/christmas/) | Starsze świąteczne demo; strona „maintenance”. | prezenty, dekoracje sezonowe | Sezonowa wariacja tokenów i sekcji promocyjnych. | `bazaar-gift` | ~ |
| Pets | [link](https://woodmart.xtemos.com/pets/) | Sklep zoologiczny: najpierw wybór zwierzęcia, potem typu produktu; karma subskrypcyjnie, zabawki impulsowo; okazje, marki, dwa listingi, blog. | sklepy zoologiczne, karma, akcesoria | Nawigacja po zwierzęciu + powtarzalne zakupy karmy (subskrypcja/ponowne zamówienie). | `bazaar-pets` | ✔ |

### Klaster F — Żywność i świeże produkty (`harvest`)

Wspólne: Kategorie z ikonami, szybkie dodawanie do koszyka z listy (ilość), promocje tygodnia, informacja o dostawie/strefach, lokalizacje sklepów, sekcje sezonowe.

| Demo | Na żywo | Cechy układu | Branże | Dlaczego | Nasz preset | Źródło |
|---|---|---|---|---|---|---|
| Vegetables | [link](https://woodmart.xtemos.com/vegetables/) | Sklep ze świeżymi produktami, katalog rotujący co tydzień, sezonowość i częste ponowne zakupy; dostawa, promocje, lokalizacje sklepów, dwa listingi. | warzywa i owoce, delikatesy, sklepy spożywcze online | Częste zakupy i krótki termin — szybkie dodawanie, promocje tygodnia i jasna dostawa. | `harvest-fresh` ⭐ | ✔ |
| Grocery | [link](https://woodmart.xtemos.com/demo-grocery/demo/grocery/) | Starsze demo spożywcze (kategorie Food, Mega Store). | supermarket online, spożywka | Duży koszyk z wielu pozycji — ilość na karcie produktu. | `harvest-pantry` | ~ |
| Organic | [link](https://woodmart.xtemos.com/demo-organic/demo/organic/) | Żywność ekologiczna (kategoria Food). | żywność eko, zdrowa żywność | Certyfikaty i pochodzenie jako argument. | `harvest-green` | ~ |
| Organic Farm | [link](https://woodmart.xtemos.com/organic-farm/) | Sklep gospodarstwa: krótka lista produktów i długa opowieść o pochodzeniu. | gospodarstwa, nabiał, sery, producenci lokalni | Pochodzenie i twórca sprzedają — miejsce na historię przy małym katalogu. | `harvest-farm` | ✔ |
| Food | [link](https://woodmart.xtemos.com/demo-food/demo/food/) | Jedzenie (kategorie Food, Service). | restauracje z dostawą, catering | Menu + zamawianie — prosty katalog dań. | `harvest-kitchen` | ~ |
| Food Delivery | [link](https://woodmart.xtemos.com/demo-food-delivery/demo/food-delivery/) | Dostawa jedzenia (kategorie Food, Service, Landing). | dostawa posiłków, dark kitchen | Szybkie zamówienie i strefy dostawy. | `harvest-delivery` | ~ |
| Coffee | [link](https://woodmart.xtemos.com/demo-coffee/demo/coffee/) | Kawa (kategoria Food). | palarnie kawy, herbata | Pochodzenie, profil smaku, subskrypcja. | `harvest-roast` | ~ |
| Drinks | [link](https://woodmart.xtemos.com/demo-drinks/demo/drinks/) | Napoje (kategoria Food); jedyne demo z pełnymi danymi w samym motywie. | napoje bezalkoholowe (woda, soki, napoje w multipakach) | Zestawy i promocje ilościowe; kaucja przy cenie. Alkohol poza zakresem (2026-12-08). | `harvest-drinks` | ~ |
| Wine | [link](https://woodmart.xtemos.com/demo-wine/demo/wine/) | Wino (kategoria Food). | wina, alkohole premium | Filtry po regionie/szczepie. **Alkohol odrzucony (decyzja 2026-12-08)** — demo tylko jako referencja układu dla soków. | → `press-juice` (ECOMMGEN-115 zamknięte) | ~ |
| Bakery | [link](https://woodmart.xtemos.com/demo-sweets-bakery/demo/sweets-bakery/) | Piekarnia/cukiernia (kategorie Food, Service). | piekarnie, cukiernie, torty na zamówienie | Zamówienia na termin odbioru — data/godzina w checkoucie. | `harvest-bakery` | ~ |
| Flowers | [link](https://woodmart.xtemos.com/demo-flowers/demo/flowers/) | Kwiaciarnia (kategoria Service). | kwiaciarnie, poczta kwiatowa | Dostawa na datę i bilecik — pola dodatkowe zamówienia. | `harvest-bloom` | ~ |
| Plants | [link](https://woodmart.xtemos.com/plants/) | Sklep z roślinami: przed zakupem klient musi znać wymagania światła i podlewania; biblioteka pielęgnacji, dostawa i zwroty. | rośliny doniczkowe, ogrodnictwo | Wymagania pielęgnacyjne decydują — ikony światła/wody na karcie i biblioteka porad. | `harvest-leaf` | ✔ |

### Klaster G — Marka rzemieślnicza (`kiln`)

Wspólne: Strona główna jako opowieść o twórcy, mały katalog, duże zdjęcia procesu, strona „o mnie/o pracowni”, zapisy na warsztaty/zajęcia.

| Demo | Na żywo | Cechy układu | Branże | Dlaczego | Nasz preset | Źródło |
|---|---|---|---|---|---|---|
| Handmade | [link](https://woodmart.xtemos.com/handmade/) | Rękodzieło; dodatkowa strona „about factory”. | rękodzieło, manufaktury | Proces wytwarzania jako argument — strona o manufakturze. | `kiln-workshop` | ~ |
| Pottery | [link](https://woodmart.xtemos.com/pottery/) | Pracownia ceramiki z ręcznie robionym, unikatowym towarem, twórca jest częścią produktu; „o mnie”, zajęcia ceramiczne. | ceramika, pracownie artystyczne, warsztaty | Unikaty i twórca — strona o autorze i zapisy na zajęcia. | `kiln-studio` | ✔ |
| Handmade Bags | [link](https://woodmart.xtemos.com/handmade-bags/) | Pracownia skórzana, gdzie materiał i wykonanie uzasadniają cenę. | galanteria skórzana, torby, portfele | Cena uzasadniona materiałem — zbliżenia, opis procesu. | `kiln-leather` | ✔ |

### Klaster H — Katalog tytułów (`shelf`)

Wspólne: Nawigacja po gatunku/autorze/platformie, okładka jako zdjęcie produktu, rekomendacje, listy „nowości/bestsellery”, warianty formatu (wydanie, nośnik).

| Demo | Na żywo | Cechy układu | Branże | Dlaczego | Nasz preset | Źródło |
|---|---|---|---|---|---|---|
| Books 2 | [link](https://woodmart.xtemos.com/books-2/) | Księgarnia nawigowana po gatunku i autorze, okładka jako zdjęcie, rekomendacje; lokalizacja księgarni, płatności, zwroty, strona podziękowania, dwa warianty karty. | księgarnie, wydawnictwa | Odkrywanie po gatunku/autorze i rekomendacje; okładka = zdjęcie. | `shelf-reader` | ✔ |
| Books | [link](https://woodmart.xtemos.com/demo-books/demo/books/) | Starsze demo księgarni. | księgarnie, antykwariaty | Prostszy wariant katalogu tytułów. | `shelf-classic` | ~ |
| Vinyls | [link](https://woodmart.xtemos.com/vinyls/) | Sklep z płytami nawigowany po gatunku, artyście i wytwórni; okładka jako zdjęcie. | płyty winylowe, muzyka, sprzęt audio | Kolekcjonerzy szukają po artyście i wytwórni. | `shelf-groove` | ✔ |
| Games | [link](https://woodmart.xtemos.com/games/) | Sklep z grami podzielony najpierw po platformie; jeden tytuł jako płyta, kod lub edycja kolekcjonerska. | gry, konsole, produkty cyfrowe | Platforma i format to warianty — nawigacja po platformie. | `shelf-play` | ✔ |
| Games Dark | [link](https://woodmart.xtemos.com/games/home-dark/) | Ciemny wariant sklepu z grami (te same podstrony co Games). | gry, gaming | Ciemny motyw dla grupy docelowej graczy — wariant tokenów. | `shelf-play-dark` | ~ |
| Toys | [link](https://woodmart.xtemos.com/demo-toys/demo/toys/) | Zabawki (brak kategorii producenta). | zabawki, gry planszowe | Filtry po wieku i kategorii, prezenty. | `shelf-toybox` | ~ |

### Klaster I — Zdrowie i apteka (`remedy`)

Wspólne: Czytelna, rzeczowa karta produktu (skład, dawkowanie, ostrzeżenia), strony składników i ekspertów, zaufanie (certyfikaty), filtry po dolegliwości/formie.

| Demo | Na żywo | Cechy układu | Branże | Dlaczego | Nasz preset | Źródło |
|---|---|---|---|---|---|---|
| Pills | [link](https://woodmart.xtemos.com/pills/) | Apteka, gdzie dokładność strony produktu ważniejsza niż klimat; strony składników i ekspertów medycznych. | suplementy, apteki, parafarmaceutyki | Skład, dawkowanie i eksperci budują zaufanie; uwaga na prawo farmaceutyczne PL. | `remedy-pharma` | ✔ |
| Medical Marijuana | [link](https://woodmart.xtemos.com/demo-medical-marijuana/demo/medical-marijuana/) | Konopie (brak kategorii producenta). | zielarnie, herbaty ziołowe, przyprawy (CBD poza zakresem od 2026-12-08) | Układ zaufania: skład, pochodzenie, sposób parzenia, kategorie według potrzeby (tylko dozwolone oświadczenia). | `remedy-herbal` | ~ |

### Klaster J — Landing jednego produktu (`solo`)

Wspólne: Jednostronicowy landing: hero produktu, sekcje cech z grafiką, opinie, FAQ, jeden wariant zakupu i CTA powtarzane w sekcjach.

| Demo | Na żywo | Cechy układu | Branże | Dlaczego | Nasz preset | Źródło |
|---|---|---|---|---|---|---|
| Landing Gadget | [link](https://woodmart.xtemos.com/demo-landing-gadget/demo/landing-gadget/) | Landing gadżetu (kategorie Electronics, Landing). | marki jednego produktu, crowdfunding | Jeden produkt, argumenty na jednej stronie. | `solo-gadget` | ~ |
| Hemp Shoes | [link](https://woodmart.xtemos.com/demo-hemp-shoes/demo/hemp-shoes/) | Landing butów (kategorie Landing, Fashion). | marka jednego modelu obuwia/odzieży | Historia materiału + jeden model w wariantach. | `solo-step` | ~ |
| Mobile App | [link](https://woodmart.xtemos.com/demo-mobile-app/?opt=mobile_app) | Landing aplikacji (kategorie Corporate, Landing). | aplikacje, produkty SaaS | Bez katalogu — sekcje cech i CTA. | `solo-app` | ~ |

### Klaster K — Usługi i strony firmowe (`studio`)

Wspólne: Strony firmowe/usługowe (kancelaria, serwis, agencja, szkoła, nieruchomości) z ofertą, zespołem, cennikiem, rezerwacją kontaktu; sklep pomocniczy lub brak sklepu.

| Demo | Na żywo | Cechy układu | Branże | Dlaczego | Nasz preset | Źródło |
|---|---|---|---|---|---|---|
| Corporate | [link](https://woodmart.xtemos.com/demo-corporate/demo/corporate/) | Strona firmowa (Corporate, Landing). | firmy B2B, producenci | Wzorzec stron „o firmie”. | `studio-corporate` | ~ |
| Corporate 2 | [link](https://woodmart.xtemos.com/demo-corporate-2/demo/corporate-2/) | Druga strona firmowa. | firmy B2B | Jw. | `studio-corporate-2` | ~ |
| Lawyer | [link](https://woodmart.xtemos.com/demo-lawyer/demo/lawyer/) | Kancelaria (Corporate, Service, Landing). | kancelarie, doradztwo | Usługi + kontakt, nie sklep. | `studio-counsel` | ~ |
| Repair | [link](https://woodmart.xtemos.com/demo-repair/demo/repair/) | Serwis (Service, Corporate, Landing). | serwisy, naprawy | Cennik usług i zgłoszenie. | `studio-repair` | ~ |
| Event Agency | [link](https://woodmart.xtemos.com/demo-event-agency/demo/event-agency/) | Agencja eventowa. | agencje eventowe | Portfolio i kontakt. | `studio-events` | ~ |
| Developer | [link](https://woodmart.xtemos.com/demo-developer/demo/developer/) | Deweloper (Corporate, Landing). | deweloperzy | Inwestycje i kontakt. | `studio-build` | ~ |
| Architecture Studio | [link](https://woodmart.xtemos.com/demo-architecture-studio/demo/architecture-studio/) | Pracownia architektoniczna. | architekci, projektanci wnętrz | Portfolio projektów. | `studio-arch` | ~ |
| Real Estate | [link](https://woodmart.xtemos.com/demo-real-estate/demo/real-estate/) | Nieruchomości. | biura nieruchomości | Oferty i kontakt. | `studio-estate` | ~ |
| School | [link](https://woodmart.xtemos.com/demo-school/demo/school/) | Szkoła (Service, Landing). | szkoły, kursy | Oferta kursów; sprzedaż kursów możliwa jako produkty. | `studio-learn` | ~ |
| Travel | [link](https://woodmart.xtemos.com/demo-travel/demo/travel/) | Podróże (Corporate, Service). | biura podróży | Oferty wyjazdów. | `studio-travel` | ~ |
| Magazine | [link](https://woodmart.xtemos.com/magazine/) | Magazyn (Corporate). | media, blogi z sklepem | Wzorzec bloga/treści. | `studio-journal` | ~ |
| Barbershop | [link](https://woodmart.xtemos.com/barbershop/) | Barber (Service, Fashion, Landing). | barberzy, salony z kosmetykami | Usługa + mały sklep z kosmetykami. | `studio-groom` | ~ |
| Beauty | [link](https://woodmart.xtemos.com/demo-beauty/demo/beauty/) | Salon urody (Fashion, Corporate, Service, Landing). | salony kosmetyczne, SPA | Usługa + produkty do domu. | `studio-beauty` | ~ |
| Cars | [link](https://woodmart.xtemos.com/home-cars/demo/cars/) | Motoryzacja (Service); strona „maintenance”. | dealerzy, warsztaty | Oferta pojazdów/usług. | `studio-auto` | ~ |
| Medical | [link](https://woodmart.xtemos.com/demo-medical/demo/medical/) | Medycyna (Service). | przychodnie, gabinety | Usługi i rejestracja, nie sklep. | `studio-clinic` | ~ |
| Digital Portfolio | [link](https://woodmart.xtemos.com/layout-digital-portfolio/?opt=layout_digital_portfolio) | Portfolio cyfrowe (Electronics). | freelancerzy, studia kreatywne | Portfolio prac. | `studio-portfolio` | ~ |

### Klaster L — Warianty układu bazowego (`frame`)

Wspólne: Warianty tej samej bazy: boxed, RTL, siatka, parallax, nieskończone przewijanie, lookbook, kategorie, landing, slider shaderowy.

| Demo | Na żywo | Cechy układu | Branże | Dlaczego | Nasz preset | Źródło |
|---|---|---|---|---|---|---|
| RTL | [link](https://woodmart.xtemos.com/home-rtl/?rtl) | Wariant RTL bazy. | rynki RTL (arabski, hebrajski) | Kierunek tekstu jako opcja tokenów/layoutu. | `frame-rtl` | ~ |
| Basic | [link](https://woodmart.xtemos.com/layout-basic/?opt=layout_basic) | Wariant „basic”. | — | Minimalna kompozycja strony głównej. | `frame-basic` | ~ |
| Layout boxed | [link](https://woodmart.xtemos.com/layout-boxed/?opt=layout_boxed) | Układ boxed. | — | Opcja szerokości kontenera. | `frame-boxed` | ~ |
| Categories | [link](https://woodmart.xtemos.com/layout-categories/?opt=layout_categories) | Strona główna oparta na kategoriach. | — | Home prowadzony kaflami kategorii. | `frame-categories` | ~ |
| Landing | [link](https://woodmart.xtemos.com/landing/?opt=layout_landing) | Wariant landing (Furniture, Landing). | — | Home jako landing. | `frame-landing` | ~ |
| Lookbook | [link](https://woodmart.xtemos.com/layout-lookbook/?opt=layout_lookbook) | Home oparty na lookbooku. | — | Lookbook z punktami produktów jako główna sekcja. | `frame-lookbook` | ~ |
| Shaders slider | [link](https://woodmart.xtemos.com/layout-video/?opt=layout_video) | Home ze sliderem wideo/shaderowym. | — | Hero wideo — uwaga na LCP/CWV. | `frame-motion` | ~ |
| Parallax | [link](https://woodmart.xtemos.com/layout-parallax/?opt=layout_parallax) | Sekcje parallax. | — | Efekt głębi — z prefers-reduced-motion. | `frame-depth` | ~ |
| Infinite scrolling | [link](https://woodmart.xtemos.com/infinite-scrolling/?opt=layout_infinite) | Listing z nieskończonym przewijaniem. | — | Opcja paginacji listingu. | `frame-scroll` | ~ |
| Grid | [link](https://woodmart.xtemos.com/layout-grid-2/?opt=layout_grid2) | Home w siatce. | — | Siatka kafli zamiast slidera. | `frame-grid` | ~ |

## Mapowanie na presety `atelier`

Preset = tokeny domyślne + kompozycja strony głównej (`home.json`) + warianty nagłówka i karty produktu (PRD-011 FR-011-04/05).
Rodzina presetów = klaster; każde demo daje jeden preset w rodzinie (nazwa `<rodzina>-<deskryptor>`), ale presety w rodzinie
współdzielą ~90% kompozycji i różnią się głównie tokenami i kolejnością sekcji.

| Rodzina | Odpowiednik w PRD-011 „Presety (start)” | Uwagi |
|---|---|---|
| `hearth` | `furniture` | rdzeń `atelier`, wzorzec dema bazowego |
| `thread` | `fashion` | próbki, tabela rozmiarów |
| `lumen` | `minimal` | edytorial, dużo światła |
| `circuit`, `bazaar`, `harvest`, `kiln`, `shelf`, `remedy`, `solo` | — (nowe) | po pilocie |
| `studio` | — | poza zakresem v1 (strony usługowe); wykorzystujemy tylko wzorce stron treści |
| `frame` | — | to nie presety, tylko opcje layoutu (boxed, RTL, infinite scroll, gęstość siatki) w tokenach/kompozycji |

> Propozycja: w PRD-011 nazwy `furniture`/`fashion`/`minimal` zastąpić `hearth`/`thread`/`lumen` (nazwy branżowe zostają jako `niches` w rejestrze). Decyzja należy do właściciela PRD.

### Rekomendacja: pierwsze 5 presetów

| # | Preset | Wzorzec | Dlaczego najpierw |
|---|---|---|---|
| 1 | `hearth-classic` | Default (Main) | Demo bazowe motywu i fixture `woo-furniture` z PRD-006 — wymusza wszystkie komponenty rdzenia (nagłówek, listing, PDP, koszyk); pozostałe presety to głównie tokeny + kompozycja. |
| 2 | `thread-campaign` | Fashion 2 | Moda to największy segment (11 dem + 7 w `lumen`); dokłada próbki, tabelę rozmiarów i sticky ATC — komponenty potrzebne w ~40% presetów. |
| 3 | `lumen-editorial` | Jewellery 2 | Tani w budowie (te same komponenty, inne tokeny/kompozycja), a pokrywa biżuterię, zegarki, perfumy, kosmetyki — dowód, że tokeny zmieniają charakter bez zmian komponentów (FR-011-04). |
| 4 | `circuit-spec` | Electronics 3 | Wymusza tabelę specyfikacji, filtry po parametrach, porównywarkę i pasek działów — 14 dem technicznych + baza pod `bazaar`. |
| 5 | `harvest-fresh` | Vegetables | Inny model zakupu (częste, szybkie dodawanie z listy, dostawa, lokalizacje) — pokrywa 12 dem spożywczych/kwiatowych; sprawdza karty z ilością i pasek darmowej dostawy. |

Te 5 presetów pokrywa rodziny 50 z 74 dem sklepowych (A, B, C, D, F). Kolejne (MEDIUM): `bazaar-mega` (najwięcej pracy: pionowe menu działów, gęste sekcje promocji), `shelf-reader`, `bazaar-pets`, `harvest-leaf`, `circuit-fit`, `circuit-niche`, `thread-little`, `lumen-shade`, `lumen-scent`, `hearth-store`, `bazaar-tech`, `bazaar-devices`.

## Wspólne komponenty

Wzorce powtarzające się w wielu demach → współdzielone komponenty React w `templates/atelier` (na bazie `storefront-kit`).

| Grupa | Komponenty | Gdzie występuje | PRD-011 |
|---|---|---|---|
| C1 Nagłówek i nawigacja | 3+ warianty nagłówka (logo lewo/środek, z paskiem działów, pionowe menu działów), sticky, mega menu z obrazkami, wyszukiwarka z podpowiedziami, pasek promocji, ikony konta/listy życzeń/koszyka z licznikami; mobile: menu off-canvas, dolny pasek nawigacji | wszystkie | inwentarz „Nagłówek”, „Mobile”; FR-011-03, 07, 08 |
| C2 Karta produktu | warianty: standard, drugie zdjęcie na hover, z próbkami, z ilością (szybkie dodanie), lista, okładka (tytuły); etykiety nowość/promocja/−%; szybki podgląd | wszystkie | „Listing”; FR-011-03, 06 |
| C3 Listing i filtry | siatka 2–5 kolumn z przełącznikiem gęstości, filtry z liczbą wyników bez przeładowania, filtry w szufladzie (mobile), sortowanie, paginacja / „pokaż więcej” / nieskończone przewijanie, nagłówek kategorii, nawigacja po atrybucie (wiek, zwierzę, platforma, kompatybilność) | wszystkie sklepowe; nawigacja po atrybucie: Kids, Pets, Games, Accessories | „Listing”; FR-011-03, 07, 10 |
| C4 Strona produktu | galeria z zoomem, miniaturami i wideo, próbki kolor/obraz/etykieta, tabela rozmiarów, przyklejony „Dodaj do koszyka”, stan i czas realizacji, cena z Omnibus, zakładki opis/specyfikacja/opinie, tabela specyfikacji, „kup razem”, produkty powiązane | wszystkie; specyfikacja: klaster D; rozmiary: B | „Produkt”; FR-011-07, 10 |
| C5 Koszyk i checkout | wysuwany mini-koszyk, pasek „do darmowej dostawy brakuje X”, strona koszyka, jednostronicowy checkout (dane, dostawa z paczkomatem, płatność, zgody), podziękowanie | wszystkie | „Koszyk i checkout”; FR-011-09 |
| C6 Sekcje strony głównej | hero/slider (też wideo), kafle kategorii (zdjęcie/ikona), karuzela i zakładki produktów, baner promocji z odliczaniem, pasek marek, lookbook z punktami produktów, opinie, blog, newsletter, USP (dostawa/zwroty), marquee, galeria w stylu social, sekcja „o twórcy” | wszystkie | „Strona główna”; FR-011-05 |
| C7 Konto i zaangażowanie | logowanie/rejestracja, konto i zamówienia, lista życzeń, porównywarka, powiadomienie o dostępności — sterowane `capabilities` | B, D, E, H | „Konto”; FR-011-03 |
| C8 Strony treści | o nas / o twórcy, kontakt, FAQ, lokalizator sklepów / salony, dostawa i zwroty, śledzenie zamówienia, blog (lista/wpis), 404, strony tematyczne (składniki, biblioteka pielęgnacji) | E, F, G, I, K | „Treści”; FR-011-07, 10 |
| C9 Tokeny i opcje layoutu | `tokens.css` z marki, tryb ciemny, RTL, boxed, gęstość siatki, ruch z `prefers-reduced-motion` (opcje z klastra L) + format presetu | wszystkie + klaster L | FR-011-04, 05, 06; NFR-011-02 |

## Uwagi prawne i branżowe (PL)

- Wino/alkohol: poza zakresem (decyzja 2026-12-08); zamiast tego soki i napoje bezalkoholowe — rodzina `press` (patrz `wokiee-demos.md`).
- Apteka/suplementy (`remedy-*`): prawo farmaceutyczne — sprzedaż leków tylko przez apteki z zezwoleniem; suplementy bez obietnic leczniczych.
- Zioła (`remedy-herbal`): żywność — informacje z 1169/2011, tylko dozwolone oświadczenia zdrowotne (1924/2006). CBD poza zakresem (status nowej żywności, decyzja 2026-12-08).
- Każdy preset: ceny z Omnibus, zgody (Consent Mode v2) — z modułów rejestru, nie z presetu.
