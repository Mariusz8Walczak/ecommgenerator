# PRD-015 — Dostępność storefrontu (WCAG 2.2 AA, ADA, EAA)

## Cel
Storefront `atelier` w każdym presecie spełnia WCAG 2.2 AA. Dowody są mierzalne: automaty w CI, ręczny protokół i raport ACR (VPAT 2.5 INT, obejmujący WCAG, EN 301 549 i Section 508). Decyzja: ADR-012. Rozwija NFR-011-02.

## Użytkownicy
| Grupa | Technologia | Na czym najczęściej się wykładamy |
|---|---|---|
| Niewidomi | NVDA/JAWS (Windows), VoiceOver (macOS/iOS), TalkBack | karuzele, mega menu, filtry, mini-koszyk, galerie |
| Słabowidzący | powiększenie 200–400%, tryb wysokiego kontrastu | reflow, kontrast, focus zasłonięty przez sticky header |
| Ruchowi | klawiatura, switch, sterowanie głosem | małe cele, przeciąganie (suwak ceny), pułapki focusu |
| Poznawczo / neuroróżnorodni | — | animacje, limity czasu, niespójna pomoc, ponowne wpisywanie danych |

## Zakres
Cały kod storefrontu: szablon, powłoka, komponenty zgodności i rekomendacji. **Poza naszym kodem:** checkout Shopify i konta klientów (Customer Accounts), czyli odpowiedzialność Shopify. ACR i deklaracja mówią to wprost.

## Wymagania funkcjonalne (komponenty)
| Id | Wymaganie | WCAG |
|---|---|---|
| FR-015-01 | Skip link „Skip to content”, landmarki (`header`, `nav` z etykietą, `main`, `footer`), jeden `h1` na stronę, logiczna hierarchia nagłówków. | 1.3.1, 2.4.1, 2.4.6 |
| FR-015-02 | Mega menu według wzorca disclosure (przycisk z `aria-expanded`, Esc zamyka, focus wraca). Brak otwierania wyłącznie na hover. | 2.1.1, 4.1.2, 1.4.13 |
| FR-015-03 | Sticky header i sticky „Add to cart” nie zasłaniają elementu z focusem (`scroll-padding`, test e2e). | 2.4.11 |
| FR-015-04 | Wszystkie cele interaktywne ≥ 24×24 px CSS (próbki kolorów, kropki karuzel, zamknięcia). | 2.5.8 |
| FR-015-05 | Suwak ceny ma alternatywę w postaci dwóch pól liczbowych. Karuzele i galeria mają przyciski zamiast samego przeciągania. | 2.5.7 |
| FR-015-06 | Karuzele bez autoodtwarzania albo z pauzą. `prefers-reduced-motion` wyłącza animacje i paralaksę. | 2.2.2, 2.3.3 |
| FR-015-07 | Filtry: zmiana wyników ogłaszana w `aria-live="polite"` („24 products”). Focus zostaje na kontrolce. Szuflada filtrów na mobile jako dialog z pułapką focusu i Esc. | 4.1.3, 2.4.3 |
| FR-015-08 | Mini-koszyk i szybki podgląd jako `dialog` (focus do środka, Esc, powrót focusu). Dodanie do koszyka ogłaszane w live region. | 4.1.2, 4.1.3 |
| FR-015-09 | Formularze (newsletter, kontakt, wyszukiwarka): widoczne etykiety, błędy tekstem powiązane `aria-describedby`, autouzupełnianie `autocomplete`. Brak ponownego wpisywania danych już podanych w tej samej sesji. | 3.3.1–3.3.3, 1.3.5, 3.3.7 |
| FR-015-10 | Pomoc (kontakt, FAQ, czat) w tym samym miejscu na każdej stronie. | 3.2.6 |
| FR-015-11 | Obrazy: `alt` z danych produktu (wymagany przy imporcie, PRD-014). Dekoracyjne `alt=""`. Hotspoty lookbooku jako przyciski z nazwą produktu. | 1.1.1 |
| FR-015-12 | Etykieta energetyczna, EnergyGuide, piktogram ładowarki, wartości odżywcze: pełna informacja także jako tekst lub tabela, nie tylko jako obraz. | 1.1.1, 1.3.1 |
| FR-015-13 | Reflow 320 px CSS bez przewijania w poziomie (poza tabelą porównania z nagłówkami). Tekst powiększony do 200% bez utraty treści. Odstępy tekstu według 1.4.12. | 1.4.4, 1.4.10, 1.4.12 |
| FR-015-14 | Kontrast: tokeny marki walidowane przy generowaniu (tekst ≥ 4,5:1, duży tekst i UI ≥ 3:1). Generator odrzuca manifest z niespełniającą parą kolorów, wskazując ją. Tryb `forced-colors` zachowuje focus i ikony. | 1.4.3, 1.4.11 |
| FR-015-15 | Wideo w hero: napisy, przycisk pauzy, brak dźwięku domyślnie. | 1.2.2, 2.2.2 |
| FR-015-16 | Strona „Accessibility” w stopce: poziom zgodności, znane ograniczenia (checkout Shopify), kontakt do zgłoszeń z czasem odpowiedzi; w UE informacja o spełnianiu wymagań usług (EAA, załącznik V). | — |

## Wymagania niefunkcjonalne (weryfikacja)
| Id | Wymaganie |
|---|---|
| NFR-015-01 | axe-core w Playwright na 11 typach stron (`atelier.pageTypes`) × 3 sklepy × 2 viewporty: 0 naruszeń `serious`/`critical`. Bramka w CI. |
| NFR-015-02 | Lighthouse Accessibility = 100 na stronie głównej, listingu, produkcie, koszyku. |
| NFR-015-03 | Scenariusz klawiaturowy e2e: od strony głównej do przekierowania do checkoutu bez myszy. Asercje na widoczny focus i kolejność tabulacji. |
| NFR-015-04 | Snapshot drzewa dostępności (Playwright `ariaSnapshot`) dla każdego komponentu szablonu. Zmiana = świadoma aktualizacja snapshotu. |
| NFR-015-05 | Ręczny protokół przed wydaniem (`docs/accessibility/protocol.md`): NVDA + Firefox, VoiceOver + Safari macOS, VoiceOver iOS, TalkBack Android, powiększenie 400%, `forced-colors`. Wynik jest wejściem do ACR. |
| NFR-015-06 | ACR (VPAT 2.5 INT) w `docs/accessibility/acr.md`, z datą, wersją i zakresem. Odświeżany przy każdym wydaniu minor. |

## Kryteria akceptacji
- Dla `showcase-{electronics,jewelry,grocery}`: NFR-015-01–03 zielone w CI, protokół ręczny wykonany, ACR i strona „Accessibility” opublikowane.
- Manifest z kolorem marki o kontraście < 4,5:1 na tle jest odrzucany przez `ecomm validate` z komunikatem wskazującym parę kolorów.

## Poza zakresem
Dostępność checkoutu i kont Shopify (poza naszym kodem). Nakładki typu „overlay” (odrzucone w ADR-012). Poziom AAA.

## Zależności
ADR-012, PRD-011 (komponenty), PRD-013 (karuzele), PRD-014 (alternatywy tekstowe etykiet).

## Otwarte
- Czy zamawiamy zewnętrzny audyt z udziałem użytkowników z niepełnosprawnościami? Dla rekrutacji wzmacnia to wiarygodność. Rekomendacja: jeden sklep (elektronika).
