# PRD-013 — Rekomendacje produktów („Customers also bought” i pokrewne)

## Cel
Moduł rekomendacji w storefroncie, który zwiększa wartość koszyka i nie wprowadza kupującego w błąd: etykieta widżetu wynika ze źródła danych (ADR-011). Najpierw dla Shopify. Kontrakt jest wspólny dla wszystkich platform (rozszerzenie PRD-011).

## Użytkownicy
- Kupujący: znajduje akcesoria i produkty komplementarne bez szukania.
- Właściciel sklepu: dostaje cross-sell bez płatnej aplikacji i ręcznie ustawia pary „pairs with”.
- Zespół sklepu: steruje regułami przez metapola i pliki danych.

## Zakres
| Widżet | Miejsce | Źródło | Etykieta (en-US) |
|---|---|---|---|
| Also bought | produkt, koszyk | metapole `ecomm.also_bought` (job co-purchase) | „Customers also bought” |
| Frequently bought together | produkt | `ecomm.also_bought` ∩ dostępne, max 3, z „Add all to cart” i sumą ceny | „Frequently bought together” |
| Pairs with / Complete the set | produkt | `productRecommendations(intent: COMPLEMENTARY)` lub `ecomm.pairs_with` | „Pairs well with” / „Complete the set” |
| Compatible accessories | produkt (elektronika) | reguła kompatybilności z metapól (np. ładowarka ≥ moc minimalna urządzenia, `USB PD`) | „Compatible accessories” |
| You may also like | produkt, 404, pusty listing | `productRecommendations(intent: RELATED)` | „You may also like” |
| Buy again | konto, strona główna (zalogowany) | historia zamówień klienta (Customer Account API) | „Buy again” |
| Recently viewed | produkt, koszyk | localStorage, bez serwera | „Recently viewed” |
| Free shipping nudge | mini-koszyk | próg darmowej dostawy + tanie produkty z `also_bought` | „Add $X for free shipping” |

## Wymagania funkcjonalne
| Id | Wymaganie |
|---|---|
| FR-013-01 | `CommerceClient` dostaje opcjonalną capability `recommendations` i metodę `getRecommendations({ productId \| cartLineIds, intent, limit })`, gdzie `intent ∈ {alsoBought, complementary, related, buyAgain}`. Wynik: `{ items, source }`, a `source` decyduje o etykiecie. Bez capability widżety są ukryte (FR-011-03). |
| FR-013-02 | Etykieta pochodzi z mapy `source → i18n key`. Komponent nie przyjmuje dowolnego nagłówka. Test: widżet z `source: related` nigdy nie renderuje „Customers also bought”. |
| FR-013-03 | Job `scripts/compute-also-bought.ts` w repo sklepu: czyta zamówienia z ostatnich N dni (domyślnie 180) przez Admin API (`read_orders`), liczy pary produktów, odrzuca pary poniżej progu `minSupport` (domyślnie 5 zamówień), sortuje po lift, a remisy rozstrzyga po `handle`. Zapisuje top K (domyślnie 8) do metapola `ecomm.also_bought` (`list.product_reference`). Uruchamiany cronem w CI, a jego konfiguracja jest w `config/recommendations.json`. |
| FR-013-04 | Job nie zapisuje danych osobowych ani identyfikatorów zamówień, tylko agregaty par produktów. Test: wynik joba nie zawiera pól klienta. |
| FR-013-05 | Rekomendacje pomijają produkty niedostępne, już obecne w koszyku, sam produkt oraz produkty niedostępne na aktywnym rynku (Markets). |
| FR-013-06 | „Frequently bought together”: checkboxy (domyślnie zaznaczone), suma ceny aktualizowana na żywo, „Add selected to cart” jednym wywołaniem `addToCart` z wieloma liniami. Pełna obsługa klawiaturą i ogłoszenie zmiany sumy przez `aria-live="polite"`. |
| FR-013-07 | Reguła kompatybilności dla elektroniki pochodzi z danych (`config/compatibility.json`: warunki na metapolach). Przykład: urządzenie z `charger.included = false` → ładowarki USB-C z `maxW ≥ device.minW` i, gdy urządzenie ma `usbPd`, również z `usbPd`. |
| FR-013-08 | Tryb mock: deterministyczna reguła na katalogu testowym (ta sama kategoria i tagi, sortowanie po `handle`) z `source: related`. Etykieta zgodna z FR-013-02. |
| FR-013-09 | Seedowanie demo: `scripts/seed-demo-orders.ts` tworzy zamówienia testowe według pliku `content/demo-orders.json` i działa wyłącznie na dev store. Skrypt sprawdza plan sklepu i odmawia na sklepie produkcyjnym. |
| FR-013-10 | Analityka: zdarzenia `view_item_list` / `select_item` z `item_list_id = source` (GA4 przez Consent Mode). Wysyłane dopiero po zgodzie, a w USA z poszanowaniem sygnału GPC (PRD-014). |

## Wymagania niefunkcjonalne
| Id | Wymaganie |
|---|---|
| NFR-013-01 | Widżety poniżej linii zgięcia ładują się leniwie (po wejściu w viewport) i nie wpływają na LCP. Zarezerwowane miejsce, więc CLS = 0. |
| NFR-013-02 | Odpowiedź rekomendacji jest cache'owana po stronie SSR (TTL 10 min, klucz: produkt + rynek). |
| NFR-013-03 | Karuzela rekomendacji spełnia WCAG 2.2 AA: przyciski przewijania, brak autoodtwarzania, alternatywa dla przeciągania (2.5.7), cele ≥ 24×24 px (2.5.8). |
| NFR-013-04 | Job co-purchase dla 10 tys. zamówień < 60 s i zgodnie z limitami Admin API (paginacja, obsługa throttlingu). |

## Kryteria akceptacji
- `showcase-electronics` (live, po seedzie): karta słuchawek bez ładowarki pokazuje „Compatible accessories” z ładowarką USB-C PD o wystarczającej mocy oraz „Customers also bought” z pozycjami wynikającymi z `content/demo-orders.json`.
- `showcase-grocery`: zalogowany klient testowy widzi „Buy again” z produktami ze swoich zamówień testowych.
- Test kontraktowy `getRecommendations` zielony dla klienta Shopify i mock.
- Test etykiet (FR-013-02) zielony.

## Poza zakresem
Modele ML, personalizacja na profilu behawioralnym, A/B testy widżetów.

## Zależności
PRD-011 (kontrakt), PRD-009 (klient Shopify), ADR-011, PRD-014 (zgody, GPC), PRD-015 (dostępność karuzel).

## Otwarte
- Próg `minSupport = 5`: czy wystarczy do ochrony prywatności przy małych sklepach, czy uzależnić go od liczby zamówień? Rekomendacja: max(5, 0,5% zamówień w oknie).
