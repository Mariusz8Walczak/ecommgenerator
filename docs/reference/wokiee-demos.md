# Katalog dem Wokiee (Shopify) → presety `atelier` (uzupełnienie katalogu WoodMart)

> Dokument referencyjny (ADR-006, PRD-011). Opisuje **wzorce UX/layoutu** dem płatnego motywu Wokiee (Shopify) — własnymi słowami.
> Uzupełnia `docs/reference/woodmart-demos.md` (klastry A–L, rodziny presetów, komponenty C1–C9) i trzyma ten sam format.
> Nie zawiera i nie może zawierać kodu, grafik, zdjęć, tekstów z dem ani nazwy Wokiee w naszych szablonach. Nasze presety mają własne nazwy;
> demo trafia wyłącznie do `referenceDemos` presetu.

Stan na: 2026-12-08 · Wokiee 3.4.1 (paczka rozpakowana w `D:/projekty/wokiee-lab/vendor/`, tylko do odczytu, poza repo)

## Źródła

- Paczka motywu: `D:/projekty/wokiee-lab/vendor/theme/install-me-wokiee-3-4-1/` — `sections/`, `snippets/`, `templates/`, `blocks/`. Nazwy sekcji posłużyły do inwentarza wzorców UX (sekcja „Nowe wzorce UX względem WoodMart”). Nie czytamy ani nie przenosimy kodu Liquid/CSS/JS.
- Podglądy na żywo: `https://<sklep>.myshopify.com/?preview_theme_id=<id>` na trzech sklepach demonstracyjnych producenta:
  - `wokiee-currency` — Fashion Demo 1–20,
  - `wokiee-demo4` — 17 dem branżowych,
  - `wokiee-video` — 20 dem branżowych.
- 30 dem jest znanych tylko z nazwy (brak publicznego podglądu) — opisy wyłącznie wnioskowane z nazwy.
- **Weryfikacja automatyczna nie działa:** parametr `preview_theme_id` ustawia sesję podglądu w przeglądarce; pobranie strony bez przeglądarki zwraca *opublikowany* motyw sklepu (sprawdzone 2026-12-08: `wokiee-video` → sklep z narzędziami niezależnie od id, `wokiee-demo4` → ogólna strona prezentacji motywu). Weryfikacja układu wymaga przeglądarki — to robią zadania „Reference capture” (zrzuty do `D:/projekty/wokiee-lab/reference/<demo>/`).
- Kolumna „Źródło”: ✔ = obejrzane (częściowo, bez dolnych sekcji), ◐ = opublikowany motyw sklepu pokazuje treść zgodną z demem, ~ = wnioskowane z nazwy dema i sekcji motywu — **do weryfikacji**.

## Co dostajemy z licencją (i czego nie potrzebujemy)

- Paczka zawiera jeden motyw Shopify (sekcje Online Store 2.0) + pliki dokumentacji. Gotowe presety dem (ustawienia `settings_data.json` + przykładowe treści) importuje się aplikacją producenta (ExIm) / przez wokiee.net po weryfikacji licencji.
- **Dla nas import presetów jest zbędny**: nie budujemy sklepów na Wokiee ani na Liquid. Potrzebny nam tylko inwentarz wzorców UX, a ten bierzemy z publicznych podglądów i nazw sekcji. Nie kupujemy dodatkowych licencji ani nie importujemy dem do żadnego sklepu.
- Wbudowane w motyw (wg sekcji): mega menu (z banerami, blogiem, siatką produktów), 4 warianty nagłówka (standard, pionowy, zamknięty, kafelkowy) + nagłówek promocyjny, szuflada koszyka z paskiem darmowej dostawy, porównywarka, lista życzeń, szybki podgląd, „ostatnio oglądane”, odbiór w sklepie, lookbook, „shop the feed”, porównanie obrazów (przed/po), pop-upy (promocja, **weryfikacja wieku**, „ktoś właśnie kupił”), strona hasła/„coming soon”, wybór kraju/waluty/języka.

## Klastry (podsumowanie)

Klastry A–L = te same co w katalogu WoodMart (rodziny `hearth` … `frame`). Wokiee dokłada demo do istniejących klastrów i **4 nowe klastry M–P**, w których UX naprawdę różni się od czegokolwiek w WoodMart.

| Klaster | Rodzina presetów | Dema Wokiee | Wspólny układ | Branże |
|---|---|---|---|---|
| A — Showroom wnętrz | `hearth` | 6 | jak w WoodMart | meble, dekor, kuchnia, pościel |
| B — Moda i odzież | `thread` | 30 | jak w WoodMart + lookbook z kartami produktów, „shop the feed”, nagłówek pionowy/zamknięty, kafle kolekcji ze zdjęciem na hover | odzież, obuwie, bielizna, torebki, parasole |
| C — Butik premium i uroda | `lumen` | 7 | jak w WoodMart | biżuteria, zegarki, perfumy, okulary, świece, suknie ślubne |
| D — Technika i specyfikacje | `circuit` | 12 | jak w WoodMart | narzędzia, elektronika, rowery, kaski, drony, outdoor, wędkarstwo, hydraulika, AGD |
| E — Megastore i marketplace | `bazaar` | 2 | jak w WoodMart | zoologia, prezenty |
| F — Żywność i świeże produkty | `harvest` | 9 | jak w WoodMart | kawa, herbata, matcha, przyprawy, cukiernia, kwiaty, rośliny, spożywka |
| G — Marka rzemieślnicza | `kiln` | 4 | jak w WoodMart | pracownie skórzane, meble na zamówienie, rękodzieło |
| H — Katalog tytułów | `shelf` | 2 | jak w WoodMart | książki, zabawki |
| I — Zdrowie i apteka | `remedy` | 2 | jak w WoodMart + **odżywki sportowe** (tabela wartości odżywczych, smaki, zestawy, subskrypcja) | drogeria/apteka, suplementy, odżywki |
| J — Landing jednego produktu | `solo` | 3 | jak w WoodMart | marki jednego produktu, start-upy |
| K — Usługi i strony firmowe | `studio` | 1 | jak w WoodMart | agencje brandingowe |
| L — Warianty układu bazowego | `frame` | 3 | jak w WoodMart (tryb ciemny, kolor marki, minimal) | — |
| **M — Części i dopasowanie do pojazdu** | **`torque`** (nowa) | 1 | Wybór pojazdu (marka → model → rocznik → silnik) jako główna nawigacja, „mój garaż” (zapamiętane pojazdy), oznaczenie „pasuje do Twojego pojazdu” na karcie i PDP, wyszukiwanie po numerze OEM/katalogowym, tabela zgodności na PDP. | części samochodowe, motocyklowe, akcesoria do aut |
| **N — Zamawianie z menu (gastronomia)** | **`plate`** (nowa) | 4 | Menu zamiast katalogu: lista dań w sekcjach z przyklejoną nawigacją kategorii, modal modyfikatorów (rozmiar, dodatki, wymagane/opcjonalne grupy), przełącznik dostawa/odbiór, czas (jak najszybciej / na godzinę), godziny otwarcia i stan „zamknięte”, minimalna wartość zamówienia, sprawdzenie strefy po kodzie pocztowym. | restauracje z dostawą, pizzerie, bubble tea, dark kitchen |
| **O — Napoje bezalkoholowe** | **`press`** (nowa) | 3 (układ) | Soki tłoczone, lemoniady i syropy. Z dem alkoholowych przenosimy **tylko układ**: rotacja partii/sezonów, zestawy degustacyjne i skrzynki mieszane, filtry po smaku/owocu, warianty pojemności. Do tego subskrypcja i informacje o żywności (skład, wartości na 100 ml). Alkohol i fajki wodne zostały odrzucone decyzją użytkownika (2026-12-08) — ryzyko prawne. | soki tłoczone, sady sprzedające bezpośrednio, lemoniady i syropy rzemieślnicze |
| **P — Przedmioty jedyne w swoim rodzaju** | **`relic`** (nowa) | 3 | Każdy produkt w 1 egzemplarzu: brak wyboru ilości, stan „sprzedane” zostaje w archiwum (dowód/portfolio), proweniencja i wymiary zamiast wariantów, zapytanie / rezerwacja / „zaproponuj cenę” obok koszyka, filtry po epoce, stylu, materiale, twórcy. | antyki, sztuka, rzeźba, vintage |

## Demo po demie

Kolumny: nazwa dema (Wokiee) · podgląd · cechy układu · branże · dlaczego · nasz preset · źródło opisu.
Preset oznaczony **(nowy)** dostaje zadanie w epiku „Phase 3c”; pozostałe mapują się na istniejące presety (patrz „Nakładanie się z presetami WoodMart”).

### Fashion Demo 1–20 (`wokiee-currency`) → klaster B (`thread`)

Wspólne (z sekcji motywu i Demo 1): slider kampanii, kafle kolekcji/kampanii (kolaż banerów), zakładki „bestsellery / trendy”, karta produktu z próbkami koloru i rozmiaru, odliczaniem promocji i etykietami, szuflada koszyka z paskiem darmowej dostawy, wybór waluty/języka. Dema różnią się kompozycją strony głównej, wariantem nagłówka i tokenami — dla nas to warianty istniejących presetów `thread-*`, nie nowe presety.

| Demo | Podgląd | Cechy układu | Branże | Dlaczego | Nasz preset | Źródło |
|---|---|---|---|---|---|---|
| Fashion Demo 1 | [link](https://wokiee-currency.myshopify.com/?preview_theme_id=129553104962) | Mega menu z działami damskie/męskie, slider kampanii sezonowych, kafle „nowości/kobiety/trendy”, kolaż sezonowy z kafelkiem wyprzedaży, siatki „bestsellery” i „trendy”, karta z próbkami koloru i rozmiaru + odliczanie, pasek darmowej dostawy w koszyku. | odzież damska i męska, multibrand | Klasyczny sklep modowy prowadzony kampaniami — potwierdza wzorzec `thread-campaign`. | `thread-campaign` | ✔ |
| Fashion Demo 2 | [link](https://wokiee-currency.myshopify.com/?preview_theme_id=134588334146) | Wariant kompozycji strony głównej mody. | odzież | Ten sam model zakupu (rozmiar/kolor). | `thread-*` (przypisać po capture) | ~ |
| Fashion Demo 3 | [link](https://wokiee-currency.myshopify.com/?preview_theme_id=134644793410) | Jw. | odzież | Jw. | `thread-*` | ~ |
| Fashion Demo 4 | [link](https://wokiee-currency.myshopify.com/?preview_theme_id=134667141186) | Jw. | odzież | Jw. | `thread-*` | ~ |
| Fashion Demo 5 | [link](https://wokiee-currency.myshopify.com/?preview_theme_id=134667468866) | Jw. | odzież | Jw. | `thread-*` | ~ |
| Fashion Demo 6 | [link](https://wokiee-currency.myshopify.com/?preview_theme_id=134765903938) | Jw. | odzież | Jw. | `thread-*` | ~ |
| Fashion Demo 7 | [link](https://wokiee-currency.myshopify.com/?preview_theme_id=134708592706) | Jw. | odzież | Jw. | `thread-*` | ~ |
| Fashion Demo 8 | [link](https://wokiee-currency.myshopify.com/?preview_theme_id=134731530306) | Jw. | odzież | Jw. | `thread-*` | ~ |
| Fashion Demo 9 | [link](https://wokiee-currency.myshopify.com/?preview_theme_id=134736347202) | Jw. | odzież | Jw. | `thread-*` | ~ |
| Fashion Demo 10 | [link](https://wokiee-currency.myshopify.com/?preview_theme_id=134737985602) | Jw. | odzież | Jw. | `thread-*` | ~ |
| Fashion Demo 11 | [link](https://wokiee-currency.myshopify.com/?preview_theme_id=134768328770) | Jw. | odzież | Jw. | `thread-*` | ~ |
| Fashion Demo 12 | [link](https://wokiee-currency.myshopify.com/?preview_theme_id=134770524226) | Jw. | odzież | Jw. | `thread-*` | ~ |
| Fashion Demo 13 | [link](https://wokiee-currency.myshopify.com/?preview_theme_id=134844317762) | Jw. | odzież | Jw. | `thread-*` | ~ |
| Fashion Demo 14 | [link](https://wokiee-currency.myshopify.com/?preview_theme_id=134846545986) | Jw. | odzież | Jw. | `thread-*` | ~ |
| Fashion Demo 15 | [link](https://wokiee-currency.myshopify.com/?preview_theme_id=134872170562) | Jw. | odzież | Jw. | `thread-*` | ~ |
| Fashion Demo 16 | [link](https://wokiee-currency.myshopify.com/?preview_theme_id=134878068802) | Jw. | odzież | Jw. | `thread-*` | ~ |
| Fashion Demo 17 | [link](https://wokiee-currency.myshopify.com/?preview_theme_id=134901399618) | Jw. | odzież | Jw. | `thread-*` | ~ |
| Fashion Demo 18 | [link](https://wokiee-currency.myshopify.com/?preview_theme_id=134932365378) | Jw. | odzież | Jw. | `thread-*` | ~ |
| Fashion Demo 19 | [link](https://wokiee-currency.myshopify.com/?preview_theme_id=134962085954) | Jw. | odzież | Jw. | `thread-*` | ~ |
| Fashion Demo 20 | [link](https://wokiee-currency.myshopify.com/?preview_theme_id=134990561346) | Jw. | odzież | Jw. | `thread-*` | ~ |

> Fashion Demo 1–20 to przede wszystkim **źródło wzorców sekcji** (lookbook, shop the feed, warianty nagłówka, porównanie obrazów, kolaże) — capture robimy na próbce, nie na wszystkich 20 (zadanie capture klastra B w Phase 3c).

### Dema branżowe `wokiee-demo4`

| Demo | Podgląd | Cechy układu | Branże | Dlaczego | Nasz preset | Źródło |
|---|---|---|---|---|---|---|
| Start up | [link](https://wokiee-demo4.myshopify.com/?preview_theme_id=128524025920) | Mały katalog, sekcje „o marce”, wideo, produkt wyróżniony, FAQ. | start-upy, nowe marki D2C | Mało produktów, dużo argumentów — bliżej landingu niż sklepu. | `solo-gadget` | ~ |
| Jewellery | [link](https://wokiee-demo4.myshopify.com/?preview_theme_id=128534642752) | Edytorial, kolekcje, galeria detalu. | biżuteria | Jak w WoodMart Jewellery 2. | `lumen-editorial` | ~ |
| Furniture | [link](https://wokiee-demo4.myshopify.com/?preview_theme_id=128555614272) | Aranżacje, kafle pokojów, lookbook. | meble | Jak WoodMart Default. | `hearth-classic` | ~ |
| Hookah | [link](https://wokiee-demo4.myshopify.com/?preview_theme_id=128496566336) | Bramka wieku, ciemne tokeny, kategorie z ikonami (motyw ma osobny zestaw ikon „hookah”), akcesoria i zestawy. | fajki wodne i akcesoria (**bez tytoniu i e-papierosów w PL**, patrz uwagi prawne) | Towar 18+ z ograniczeniami reklamy — bramka wieku i ostrożna komunikacja to rdzeń, nie dodatek. | — **odrzucone** (zakaz sprzedaży na odległość wyrobów tytoniowych w PL); układ niewykorzystany | ~ |
| Books | [link](https://wokiee-demo4.myshopify.com/?preview_theme_id=128497877056) | Nawigacja po gatunku, okładki. | księgarnie | Jak WoodMart Books 2. | `shelf-reader` | ~ |
| Antiques | [link](https://wokiee-demo4.myshopify.com/?preview_theme_id=128514064448) | Pojedyncze egzemplarze, duże zdjęcia detalu, opisy pochodzenia, epoki/style. | antykwariaty, vintage, kolekcjonerstwo | Egzemplarz jest jeden: zamiast ilości i wariantów liczy się proweniencja, stan i wymiary; sprzedane pozycje budują wiarygodność. | `relic-antique` **(nowy)** | ~ |
| Single Product 2 | [link](https://wokiee-demo4.myshopify.com/?preview_theme_id=128514785344) | Landing jednego produktu. | marki jednego produktu | Jak WoodMart Landing Gadget. | `solo-gadget` | ~ |
| Wine | [link](https://wokiee-demo4.myshopify.com/?preview_theme_id=128564592704) | Bramka wieku, filtry region/szczep/kolor, karta z profilem smaku. | wina | Alkohol 18+ — bramka wieku i filtry po pochodzeniu. | tylko układ → `press-juice` (alkohol odrzucony; ECOMMGEN-115 zamknięte) | ~ |
| Craft Beer | [link](https://wokiee-demo4.myshopify.com/?preview_theme_id=128580583488) | Bramka wieku, filtry styl/ABV/IBU/browar, zestawy degustacyjne, nowe warki. | browary rzemieślnicze, sklepy z piwem | Piwo kupuje się po stylu i nowościach (rotacja warek); zestawy mieszane podnoszą koszyk; reklama piwa w PL ma osobne reguły. | tylko układ → `press-juice` ⭐ i `press-soda` **(nowe)** | ~ |
| Clothing | [link](https://wokiee-demo4.myshopify.com/?preview_theme_id=128582058048) | Sklep odzieżowy. | odzież | Jak WoodMart Fashion. | `thread-classic` | ~ |
| Helmets & Eyewear | [link](https://wokiee-demo4.myshopify.com/?preview_theme_id=128600932416) | Kaski i gogle: rozmiar obwodu głowy, certyfikaty, kompatybilność. | kaski moto/rowerowe, gogle | Bezpieczeństwo i rozmiar — specyfikacja + tabela rozmiarów. | `circuit-moto` | ~ |
| Perfume | [link](https://wokiee-demo4.myshopify.com/?preview_theme_id=128606240832) | Perfumeria. | perfumy | Jak WoodMart Perfumes. | `lumen-scent` | ~ |
| American Football | [link](https://wokiee-demo4.myshopify.com/?preview_theme_id=128634257472) | Sprzęt i odzież drużynowa. | sporty drużynowe | Rozmiarówka + sprzęt. | `thread-active` | ~ |
| Sports Nutrition | [link](https://wokiee-demo4.myshopify.com/?preview_theme_id=128636125248) | Smaki jako warianty, gramatura, tabela wartości odżywczych, zestawy (stack), subskrypcja. | odżywki, suplementy sportowe | Klient wybiera cel (masa, regeneracja) i smak; obowiązkowe informacje o żywności muszą być widoczne przed zakupem. Inny charakter niż apteka (energiczny D2C). | `remedy-fuel` **(nowy)** | ~ |
| Pets | [link](https://wokiee-demo4.myshopify.com/?preview_theme_id=128655294528) | Nawigacja po zwierzęciu (motyw ma zestaw ikon „pets”). | zoologia | Jak WoodMart Pets. | `bazaar-pets` | ~ |
| Toys | [link](https://wokiee-demo4.myshopify.com/?preview_theme_id=128699760704) | Zabawki po wieku. | zabawki | Jak WoodMart Toys. | `shelf-toybox` | ~ |
| Drug Store | [link](https://wokiee-demo4.myshopify.com/?preview_theme_id=128733380672) | Drogeria/apteka. | drogerie, parafarmaceutyki | Jak WoodMart Pills. | `remedy-pharma` | ~ |

### Dema branżowe `wokiee-video`

| Demo | Podgląd | Cechy układu | Branże | Dlaczego | Nasz preset | Źródło |
|---|---|---|---|---|---|---|
| Car Parts | [link](https://wokiee-video.myshopify.com/?preview_theme_id=127909167186) | Części samochodowe; motyw ma zestaw ikon „vehicle”. Oczekiwany wybór pojazdu, marki producentów, wyszukiwanie po numerze. | części i akcesoria samochodowe | Część musi pasować do auta — dobór pojazdu jest główną nawigacją; błędne dopasowanie = zwrot. | `torque-parts` **(nowy)** ⭐ | ~ |
| Bicycle | [link](https://wokiee-video.myshopify.com/?preview_theme_id=127917097042) | Rowery i części. | rowery | Jak WoodMart Bikes. | `circuit-ride` | ~ |
| Tools | [link](https://wokiee-video.myshopify.com/?preview_theme_id=127965003858) | Nagłówek z telefonem i godzinami, menu „Kupuj wg…”, hero z wyszukiwarką, kafle kategorii, siatka marek, ulubione klientów, oferty specjalne + produkt wyróżniony, listy podkategorii, blog, FAQ gwarancyjne, USP, newsletter, punkt odbioru (godziny, adres). | narzędzia, elektronarzędzia, ogród | Katalog parametryczny + autoryzowany dealer (gwarancja, odbiór osobisty). | `circuit-tools` | ◐ |
| Restaurant delivery | [link](https://wokiee-video.myshopify.com/?preview_theme_id=128079626322) | Menu dań w sekcjach, dodatki, godziny otwarcia, dostawa/odbiór. | restauracje z dostawą | Zamówienie z menu to inny przepływ niż sklep: modyfikatory dań, czas realizacji, strefa dostawy, minimalne zamówienie. | `plate-delivery` **(nowy)** ⭐ | ~ |
| Lingerie | [link](https://wokiee-video.myshopify.com/?preview_theme_id=128070484050) | Bielizna. | bielizna | Jak WoodMart Lingerie. | `thread-intimate` | ~ |
| Electronics | [link](https://wokiee-video.myshopify.com/?preview_theme_id=128058064978) | Elektronika (zestaw ikon „electronics”). | elektronika | Jak WoodMart Electronics 3. | `circuit-spec` | ~ |
| Furniture workshop | [link](https://wokiee-video.myshopify.com/?preview_theme_id=128047513682) | Stolarnia: proces, meble na zamówienie. | stolarnie, meble na wymiar | Proces i rzemiosło jako argument. | `kiln-workshop` | ~ |
| Beauty | [link](https://wokiee-video.myshopify.com/?preview_theme_id=128028213330) | Kosmetyki, porównanie przed/po (sekcja image comparison). | pielęgnacja | Jak WoodMart Cosmetics + porównanie efektu. | `lumen-care` | ~ |
| Shoes | [link](https://wokiee-video.myshopify.com/?preview_theme_id=128017760338) | Obuwie. | obuwie | Jak WoodMart Shoes. | `thread-step` | ~ |
| Watches | [link](https://wokiee-video.myshopify.com/?preview_theme_id=127995117650) | Zegarki. | zegarki | Jak WoodMart Watches. | `lumen-time` | ~ |
| Cakes | [link](https://wokiee-video.myshopify.com/?preview_theme_id=128009109586) | Torty i ciasta na zamówienie. | cukiernie | Termin odbioru/dostawy, personalizacja. | `harvest-bakery` | ~ |
| Lifestyle | [link](https://wokiee-video.myshopify.com/?preview_theme_id=128010780754) | Produkty lifestyle/dekor. | lifestyle, dekoracje | Zakup z inspiracji. | `hearth-decor` | ~ |
| Cookware | [link](https://wokiee-video.myshopify.com/?preview_theme_id=127984959570) | Naczynia kuchenne: materiał, kompatybilność z płytą (indukcja). | naczynia, akcesoria kuchenne | Dom + parametry; wystarczy preset dekor z tabelą specyfikacji. | `hearth-decor` | ~ |
| Coffee | [link](https://wokiee-video.myshopify.com/?preview_theme_id=127973589074) | Kawa: pochodzenie, profil, mielenie. | palarnie | Jak WoodMart Coffee. | `harvest-roast` | ~ |
| Restaurant delivery 2 | [link](https://wokiee-video.myshopify.com/?preview_theme_id=127953961042) | Drugi wariant dostawy jedzenia (bardziej rozbudowane modyfikatory, zestawy). | pizzerie, burgery, fast casual | Dania konfigurowane (rozmiar, ciasto, dodatki, pół na pół) — modyfikatory to główna interakcja. | `plate-pizza` **(nowy)** | ~ |
| Tea | [link](https://wokiee-video.myshopify.com/?preview_theme_id=127943082066) | Herbata. | herbaciarnie | Jak kawa: pochodzenie i profil. | `harvest-roast` | ~ |
| Leather workshop | [link](https://wokiee-video.myshopify.com/?preview_theme_id=127944097874) | Pracownia skórzana. | galanteria skórzana | Jak WoodMart Handmade Bags. | `kiln-leather` | ~ |
| Artisan | [link](https://wokiee-video.myshopify.com/?preview_theme_id=127928598610) | Rękodzieło. | rękodzieło | Jak WoodMart Handmade. | `kiln-workshop` | ~ |
| Single Product | [link](https://wokiee-video.myshopify.com/?preview_theme_id=127935938642) | Landing jednego produktu. | marki jednego produktu | Jak WoodMart Landing Gadget. | `solo-gadget` | ~ |
| T-shirts | [link](https://wokiee-video.myshopify.com/?preview_theme_id=128411730002) | Koszulki z nadrukiem. | print on demand | Jak WoodMart T-shirts. | `thread-print` | ~ |

### Dema znane tylko z nazwy (brak podglądu)

| Demo | Branże | Dlaczego | Nasz preset | Źródło |
|---|---|---|---|---|
| Black Store | marki o ciemnej identyfikacji | Wariant tokenów (tryb ciemny). | `hearth-night` / opcja `frame` | ~ |
| Fishing | wędkarstwo | Sprzęt parametryczny. | `circuit-outdoor` | ~ |
| Grocer | spożywka | Szybkie dodawanie, dostawa. | `harvest-pantry` | ~ |
| Sunglasses | okulary przeciwsłoneczne | Kształt oprawek. | `lumen-optic` | ~ |
| Yoga | odzież i akcesoria do jogi | Odzież sportowa. | `thread-active` | ~ |
| Suitcase | walizki, podróże | Pojemność i wymiary (limity linii lotniczych). | `circuit-gear` | ~ |
| Phone Accessories | etui, ładowarki | Dobór pod model urządzenia. | `circuit-fit` | ~ |
| Handbag | torebki | Materiał i wykonanie. | `kiln-leather` | ~ |
| Plants | rośliny | Wymagania pielęgnacyjne. | `harvest-leaf` | ~ |
| Flower Boutique | kwiaciarnie | Dostawa na datę, bilecik. | `harvest-bloom` | ~ |
| Drone Gear | drony i akcesoria | Entuzjaści i specyfikacja. | `circuit-niche` | ~ |
| Gift | prezenty | Prezentowniki. | `bazaar-gift` | ~ |
| Umbrella | parasole | Prosty katalog modowo-akcesoryjny. | `thread-classic` | ~ |
| Spices & Blends | przyprawy | Pochodzenie, mieszanki, zestawy. | `harvest-roast` | ~ |
| Minimal | — | Minimalna kompozycja. | `hearth-pure` / `frame-basic` | ~ |
| Bathroom Plumbing | hydraulika, łazienki | Części i parametry. | `circuit-build` | ~ |
| Pizza Delivery | pizzerie | Modyfikatory dań, dostawa. | `plate-pizza` **(nowy)** | ~ |
| Wedding Boutique | suknie ślubne | Edytorial + umówienie przymiarki (wzorzec rezerwacji z `studio`). | `lumen-editorial` | ~ |
| Yellow Store | — | Wariant tokenów (kolor marki). | opcja `frame` | ~ |
| Matcha Tea | herbata matcha | Jak herbata. | `harvest-roast` | ~ |
| Bubble Tea | bubble tea | Napój konfigurowany (słodkość, lód, dodatki) — modyfikatory. | `plate-pizza` (modyfikatory) | ~ |
| Outdoor Gear | outdoor (zestaw ikon „outdoor gear”) | Parametry sprzętu. | `circuit-outdoor` | ~ |
| Coming Soon Fashion | marki przed premierą | Strona „wkrótce” z odliczaniem i zapisem na listę — komponent C15, nie preset. | `thread-*` + C15 | ~ |
| Sneaker | sneakersy, dropy | Premiery (kalendarz dropów, „powiadom mnie”) — kandydat na wariant `thread-drop` po weryfikacji, bez zadania. | `thread-step` | ~ |
| Art | galerie sztuki, artyści | Dzieła jednostkowe, zapytanie/rezerwacja, certyfikat autentyczności. | `relic-art` **(nowy)** | ~ |
| Scented Candle | świece zapachowe | Nuty zapachowe. | `lumen-scent` | ~ |
| Bedding & Linen | pościel, tekstylia | Rozmiar łóżka jako wariant. | `hearth-decor` | ~ |
| Branding Agency | agencje | Portfolio, nie sklep. | `studio-portfolio` | ~ |
| Sculptor's Studio | rzeźba, pracownie | Dzieła jednostkowe + historia twórcy. | `relic-art` **(nowy)** | ~ |
| Home Appliances | AGD | Parametry + **etykieta energetyczna UE**. | `bazaar-tech` / `circuit-home` + C16 | ~ |

## Nowe rodziny i presety (Phase 3c)

| Rodzina | Preset | Wzorzec (Wokiee) | Dlaczego osobna rodzina |
|---|---|---|---|
| `torque` | `torque-parts` ⭐ | Car Parts | Nawigacja zaczyna się od pojazdu, nie kategorii; garaż zapamiętuje auto między wizytami; każda karta i PDP potwierdza dopasowanie. WoodMart `circuit-moto`/`circuit-fit` mają tylko filtr kompatybilności — za mało dla katalogu części. |
| `plate` | `plate-delivery` ⭐ | Restaurant delivery | Menu (lista z nawigacją sekcji), modyfikatory, czas i tryb realizacji, godziny otwarcia, minimalne zamówienie, strefy. WoodMart `harvest-kitchen`/`harvest-delivery` są wnioskowane i traktują jedzenie jak katalog. |
| `plate` | `plate-pizza` | Restaurant delivery 2, Pizza Delivery, Bubble Tea | Dania konfigurowane wieloetapowo (rozmiar → ciasto → dodatki, pół na pół, zestawy). |
| `press` | `press-juice` ⭐ | Craft Beer, Wine (tylko układ), Coffee/Tea (subskrypcja) | Soki tłoczone: pojemności (250 ml / 750 ml / 3 l), zestawy i skrzynki, subskrypcja dostaw, dostawa z łańcuchem chłodniczym lub odbiór, informacje o żywności przed zakupem. |
| `press` | `press-soda` | Craft Beer (tylko układ) | Lemoniady i syropy rzemieślnicze: krótkie serie (prawdziwy stan magazynu), skrzynka mieszana, przepisy na mocktaile, informacja o systemie kaucyjnym. |
| `relic` | `relic-antique` ⭐ | Antiques | Egzemplarz jedyny, archiwum sprzedanych, proweniencja, zapytanie/rezerwacja. |
| `relic` | `relic-art` | Art, Sculptor's Studio (bez podglądu) | Dzieła z certyfikatem autentyczności, artysta jako filtr, zapytanie o cenę/wysyłkę dzieła. |
| `remedy` | `remedy-fuel` | Sports Nutrition | Wariant istniejącej rodziny: smaki, gramatura, tabela wartości odżywczych, stack/subskrypcja, energiczne tokeny. |

> Alkohol (Craft Beer, Wine) i fajki wodne (Hookah) zostały odrzucone decyzją użytkownika (2026-12-08). Rodzina `proof` i komponent C10 (bramka wieku) nie powstają; ECOMMGEN-115 (`harvest-cellar`) i ECOMMGEN-165 (C10) zamknięte. Dema alkoholowe służą wyłącznie jako referencja układu dla rodziny `press`.

## Nowe wzorce UX względem WoodMart

Sekcje motywu Wokiee (nazwy plików w `sections/` / `snippets/`), które nie są pokryte przez C1–C9 z katalogu WoodMart. Lookbook z punktami, pasek darmowej dostawy, porównywarka, lista życzeń, marquee i mega menu **już są** w C1–C9 — nie dublujemy ich.

| Nowa grupa | Wzorce | Sekcje Wokiee (inwentarz) | Gdzie potrzebne |
|---|---|---|---|
| ~~C10 Bramka wieku~~ | **odrzucone** (brak branż z ograniczeniem wieku po decyzji 2026-12-08; ECOMMGEN-165 zamknięte) | — | — |
| C11 Dopasowanie do pojazdu | selektor marka/model/rocznik/silnik (kaskadowy), „mój garaż” (localStorage + konto), filtr listingu po pojeździe, znacznik „pasuje / nie pasuje” na karcie, tabela zgodności na PDP, wyszukiwanie po numerze OEM | brak gotowej sekcji (zestaw ikon `icons-list-vehicle`, wyszukiwarka, `featured-collection-tabs`) — wzorzec branżowy | `torque-*`, opcjonalnie `circuit-moto`, `circuit-ride`, `circuit-fit` |
| C12 Zamawianie z menu | listing w formie menu z przyklejoną nawigacją sekcji (scrollspy), modal modyfikatorów (grupy wymagane/opcjonalne, min/max, dopłaty), przełącznik dostawa/odbiór, slot czasu (ASAP/na godzinę), godziny otwarcia i stan „zamknięte — zamów na później”, minimalna wartość zamówienia, sprawdzenie strefy po kodzie pocztowym | `product-list-vertical-tabs`, `list-of-products`, `pickup-availability`, `cart-free-delivery` (jako wzorzec progu) | `plate-*`, `harvest-kitchen`, `harvest-delivery`, `harvest-bakery` |
| C13 Rozszerzone sekcje strony głównej | „shop the feed” (siatka social z oznaczonymi produktami), porównanie obrazów przed/po (suwak), lista tekstowa ze zdjęciem na hover, kolekcja w „spotlight”, przewijany pasek produktów (ticker kolekcji), liczniki (liczby z animacją), produkty w zakładkach pionowych, kolaż banerów, duże opinie, galeria | `shop-the-feed`, `image-comparison`, `list-with-hover-image`, `collection-list-spotlight`, `ticker-collection`, `counter-number-showcase`, `product-list-vertical-tabs`, `banners-collage`, `collage`, `wokiee-review-large`, `gallery`, `media-with-text-collage` | wszystkie rodziny (biblioteka sekcji `home.json`) |
| C14 Dodatkowe warianty nagłówka | nagłówek pionowy (panel boczny na całą wysokość), nagłówek „zamknięty” (logo + hamburger, menu pełnoekranowe), menu kafelkowe (działy jako kafle ze zdjęciem), nagłówek promocyjny (pas z obrazem nad nagłówkiem), wybór kraju/waluty/języka, przyklejona nawigacja w stopce (mobile) | `header-vertical`, `header-closed`, `header-tiles`, `promo-header`, `header-country-selector`, `header-language-selector`, `footer-sticky-nav` | `thread`, `lumen`, `relic`, `kiln`; selektor waluty — sklepy z wieloma rynkami |
| C15 Pop-upy i strona przedpremierowa | pop-up promocji/newslettera (częstotliwość, zgody), powiadomienia o sprzedaży **tylko z prawdziwych danych** (patrz uwagi prawne), strona „wkrótce/hasło” z odliczaniem i zapisem na listę oczekujących | `promotion-popup`, `current-sales-popup`, `main-password-header/footer` | `thread`, `solo`, każdy sklep przed startem |
| C16 Informacje regulowane na karcie produktu | blok GPSR (producent/osoba odpowiedzialna w UE, identyfikator, ostrzeżenia), etykieta energetyczna UE + karta informacyjna (wyświetlanie zagnieżdżone), informacje o żywności (skład, alergeny wyróżnione, tabela wartości odżywczych, masa netto) | brak w motywie jako całość (`page-icons`, `accordion`, zakładki PDP) — wymóg prawny UE | wszystkie; obowiązkowo `harvest`, `plate`, `remedy-fuel`, `press`, AGD/RTV w `circuit`/`bazaar` |
| C17 Odbiór w sklepie i produkty uzupełniające | dostępność w punktach odbioru na PDP (per lokalizacja, czas przygotowania), wybór punktu w koszyku, produkty uzupełniające (karta „dobierz do”) | `pickup-availability`, `product-card-complementary`, `product-recommendations`, `product-recently-viewed` | `circuit-tools`, `torque`, `hearth-store`, `bazaar-tech`, `plate` (odbiór) |

## Nakładanie się z presetami WoodMart (bez nowych zadań)

Dema Wokiee, które dublują istniejące presety. Dla najważniejszych dodano komentarz w istniejącym zadaniu (dodatkowa referencja Wokiee); reszta — tylko ten wpis.

| Dema Wokiee | Istniejący preset (zadanie) | Komentarz w zadaniu |
|---|---|---|
| Fashion Demo 1 (+ Demo 2–20, Clothing, Umbrella) | `thread-campaign` (ECOMMGEN-65), `thread-classic` (ECOMMGEN-66) | ✔ ECOMMGEN-65 |
| Furniture, Lifestyle, Cookware, Bedding & Linen | `hearth-classic` (ECOMMGEN-59), `hearth-decor` (ECOMMGEN-62) | ✔ ECOMMGEN-59 |
| Jewellery, Wedding Boutique | `lumen-editorial` (ECOMMGEN-76) | ✔ ECOMMGEN-76 |
| Perfume, Scented Candle | `lumen-scent` (ECOMMGEN-80) | — |
| Watches / Beauty / Sunglasses | `lumen-time` / `lumen-care` / `lumen-optic` | — |
| Electronics | `circuit-spec` (ECOMMGEN-83) | ✔ ECOMMGEN-83 |
| Tools | `circuit-tools` (ECOMMGEN-89) | ✔ ECOMMGEN-89 |
| Phone Accessories / Drone Gear / Suitcase / Fishing, Outdoor Gear / Bathroom Plumbing | `circuit-fit` / `circuit-niche` / `circuit-gear` / `circuit-outdoor` / `circuit-build` | — |
| Bicycle / Helmets & Eyewear | `circuit-ride` (ECOMMGEN-94) / `circuit-moto` (ECOMMGEN-95) | ✔ ECOMMGEN-95 (C11 opcjonalnie) |
| Home Appliances | `bazaar-tech` (ECOMMGEN-98) | ✔ ECOMMGEN-98 (C16 etykieta energetyczna) |
| Pets | `bazaar-pets` (ECOMMGEN-106) | ✔ ECOMMGEN-106 |
| Gift | `bazaar-gift` | — |
| Grocer / Coffee, Tea, Matcha, Spices / Cakes / Flower Boutique / Plants | `harvest-pantry` / `harvest-roast` (ECOMMGEN-113) / `harvest-bakery` / `harvest-bloom` / `harvest-leaf` | ✔ ECOMMGEN-113 |
| Wine | tylko układ → `press-juice` | ECOMMGEN-115 zamknięte |
| Restaurant delivery (pokrewne) | `harvest-delivery` (ECOMMGEN-112) | ✔ ECOMMGEN-112 (wskazanie na rodzinę `plate`) |
| Furniture workshop, Artisan / Leather workshop, Handbag | `kiln-workshop` / `kiln-leather` | — |
| Books / Toys | `shelf-reader` / `shelf-toybox` | — |
| Drug Store | `remedy-pharma` (ECOMMGEN-128) | ✔ ECOMMGEN-128 |
| Single Product, Single Product 2, Start up | `solo-gadget` | — |
| Lingerie / Shoes, Sneaker / T-shirts / American Football, Yoga | `thread-intimate` / `thread-step` / `thread-print` / `thread-active` | — |
| Branding Agency | `studio-portfolio` | — |
| Black Store, Yellow Store, Minimal | `hearth-night`, `frame-*` (opcje tokenów) | — |

## Uwagi prawne i branżowe (PL/UE)

> Notatki planistyczne, nie porada prawna — przed uruchomieniem sklepu w danej branży potwierdzić u prawnika klienta (oznaczone „do weryfikacji prawnej”).

- **Alkohol i fajki wodne:** poza zakresem fabryki (decyzja 2026-12-08) — sprzedaż alkoholu przez internet w PL jest prawnie sporna, a wyrobów tytoniowych i e-papierosów na odległość zakazana. Rekomender ma zwracać dla tych nisz jawny powód „nieobsługiwane — wymaga analizy prawnej”.
- **Soki i napoje (`press-*`):** żywność — informacje z rozp. 1169/2011 przed zakupem (skład, alergeny, wartość odżywcza na 100 ml, objętość netto, podmiot odpowiedzialny, warunki przechowywania, data minimalnej trwałości). „Bez dodatku cukru” tylko zgodnie z rozp. 1924/2006; sok 100% nie może mieć dodanego cukru (dyrektywa 2001/112/WE z późn. zm.). Butelki objęte systemem kaucyjnym (od 2025) — informacja o kaucji przy cenie. Soki niepasteryzowane: krótki termin i łańcuch chłodniczy → ograniczenie metod dostawy.
- **Apteka/drogeria (`remedy-pharma`, Drug Store):** leki (także OTC) wysyłkowo tylko apteka ogólnodostępna z zezwoleniem i zgłoszeniem sprzedaży wysyłkowej (logo wspólne UE na stronie); leki Rx — zakaz sprzedaży wysyłkowej; drogeria bez zezwolenia — tylko kosmetyki i suplementy.
- **Odżywki/suplementy (`remedy-fuel`):** suplement diety to żywność — obowiązkowe informacje (rozporządzenie 1169/2011) muszą być dostępne przed zawarciem umowy (skład, alergeny wyróżnione, wartość odżywcza, masa netto, podmiot odpowiedzialny); tylko dozwolone oświadczenia zdrowotne (rozp. 1924/2006, rejestr UE); bez obietnic leczniczych.
- **Gastronomia (`plate-*`):** alergeny dań muszą być podane przed zamówieniem (1169/2011 dla żywności nieopakowanej — informacja dostępna dla klienta); alkoholu w menu nie obsługujemy; ceny z dostawą i opłatą serwisową jasno przed zamówieniem.
- **AGD/RTV (Home Appliances, `bazaar-tech`, `circuit-*`):** etykieta energetyczna UE (rozp. 2017/1369 i rozporządzenia delegowane) — klasa energetyczna przy cenie na listingu i PDP, etykieta i karta informacyjna produktu dostępne (wyświetlanie zagnieżdżone) — C16.
- **Wszystkie presety:** GPSR (rozp. 2023/988) — na stronie produktu dane producenta/osoby odpowiedzialnej w UE, identyfikator produktu, ostrzeżenia i informacje o bezpieczeństwie (C16); ceny z Omnibus, zgody (Consent Mode v2) — z modułów rejestru, nie z presetu.
- **Powiadomienia „ktoś właśnie kupił” (C15):** wyświetlane tylko z prawdziwych, aktualnych zamówień (bez fikcyjnych imion/miast), inaczej to wprowadzająca w błąd praktyka rynkowa (ustawa o przeciwdziałaniu nieuczciwym praktykom rynkowym, dyrektywa Omnibus); domyślnie wyłączone. Podobnie odliczania promocji muszą odpowiadać prawdziwym terminom.
- **Antyki i sztuka (`relic-*`):** wywóz zabytków poza PL może wymagać pozwolenia (ustawa o ochronie zabytków) — informacja na PDP i w regulaminie; przy sprzedaży dzieł przez przedsiębiorcę — droit de suite po stronie sprzedawcy, nie storefrontu; **do weryfikacji prawnej**.

## Kolejność (rekomendacja)

Zadania: epik „Phase 3c: Wokiee-derived presets” w task-managerze (`ecommgen`) — capture ECOMMGEN-159…164, komponenty C10–C17 ECOMMGEN-165…172, presety ECOMMGEN-173…180, rejestr/rekomender ECOMMGEN-181.

1. Capture klastrów M, N, O (przeglądarka, publiczne podglądy) — bez nich nowe komponenty są projektowane na podstawie nazw.
2. C16 (informacje regulowane) — dotyczy wszystkich presetów, w tym istniejących.
3. C12, C11 — warunek nowych rodzin.
4. Presety ⭐: `press-juice` (zrobiony pierwszy, prototyp), `plate-delivery`, `torque-parts`, `relic-antique`; potem pozostałe.
5. C13–C15, C17 — rozszerzenie biblioteki, zgodnie z potrzebami pilotów.
