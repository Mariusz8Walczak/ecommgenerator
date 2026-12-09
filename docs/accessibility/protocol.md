# Protokół ręcznego testu dostępności — szablon (NFR-015-05)

> Szablon dla repo sklepu: skopiuj do `docs/accessibility/protocol.md` sklepu i wypełnij przed każdym wydaniem minor.
> Wynik protokołu jest wejściem do raportu ACR (`acr.md`). Automaty (axe-core, Lighthouse) wykrywają ok. 30–40% problemów —
> ten protokół pokrywa resztę.

| Pole | Wartość |
|---|---|
| Sklep | `<nazwa>` (`<domena>`) |
| Wersja storefrontu / generatora | `<wersja>` / `<generatorVersion z ecomm.lock.json>` |
| Preset | `<preset>` |
| Data | `<RRRR-MM-DD>` |
| Wykonał(a) | `<imię i nazwisko>` |
| Wynik automatów | `pnpm --filter storefront test:a11y` — `<0 serious/critical / liczba>`; Lighthouse Accessibility: home `<>`, listing `<>`, produkt `<>`, koszyk `<>` |

## Konfiguracje

| Id | Technologia | Urządzenie |
|---|---|---|
| K1 | NVDA (aktualna) + Firefox | Windows |
| K2 | VoiceOver + Safari | macOS |
| K3 | VoiceOver + Safari | iOS |
| K4 | TalkBack + Chrome | Android |
| K5 | Powiększenie 400% (1280 px → 320 px CSS) | dowolna przeglądarka desktop |
| K6 | Tryb `forced-colors` (Kontrast wysoki Windows) | Windows + Edge |
| K7 | Tylko klawiatura (bez myszy) | dowolna |

## Scenariusze

Wynik: **OK** / **Problem** (opis + kryterium WCAG + priorytet) / **N/D**. Każdy scenariusz w każdej konfiguracji, w której ma sens.

| # | Scenariusz | Na co patrzymy | WCAG | K1 | K2 | K3 | K4 | K5 | K6 | K7 |
|---|---|---|---|---|---|---|---|---|---|---|
| S1 | Strona główna: skip link, nagłówki, landmarki | „Przejdź do treści” jako pierwszy, jeden `h1`, lista nagłówków i regionów ma sens | 1.3.1, 2.4.1, 2.4.6 | | | | | | | |
| S2 | Mega menu i menu mobilne | przycisk ogłasza stan rozwinięcia, Esc zamyka, focus wraca; menu mobilne jako dialog | 2.1.1, 4.1.2, 1.4.13 | | | | | | | |
| S3 | Karuzele i galeria produktu | przyciski Poprzednie/Następne z nazwą, brak autoodtwarzania, miniatury jako przyciski | 2.2.2, 2.5.7 | | | | | | | |
| S4 | Listing: filtry i sortowanie | liczba wyników ogłaszana, focus zostaje na filtrze; szuflada filtrów na mobile z pułapką focusu i Esc | 4.1.3, 2.4.3 | | | | | | | |
| S5 | Karta produktu: warianty, ilość, „Dodaj do koszyka” | warianty jako grupa radio z etykietą, ogłoszenie dodania, sticky pasek nie zasłania focusu | 1.3.1, 4.1.3, 2.4.11 | | | | | | | |
| S6 | Informacje obowiązkowe (skład, wartości odżywcze, etykiety energetyczne) | pełna informacja tekstem lub tabelą, nie tylko obraz | 1.1.1, 1.3.1 | | | | | | | |
| S7 | Mini-koszyk | dialog: focus w środku, Tab nie wychodzi, Esc zamyka, focus wraca | 4.1.2, 2.4.3 | | | | | | | |
| S8 | Koszyk: zmiana ilości, usuwanie, kod rabatowy | etykiety pól, cele ≥ 24 px, komunikaty | 3.3.2, 2.5.8 | | | | | | | |
| S9 | Checkout (nasz) / przejście do checkoutu platformy | etykiety, `autocomplete`, błędy tekstem; przy checkout hosted — tylko przekierowanie (poza zakresem) | 3.3.1–3.3.3, 1.3.5 | | | | | | | |
| S10 | Newsletter i wyszukiwarka | widoczne etykiety, błąd powiązany z polem, komunikat o sukcesie | 3.3.1, 3.3.2, 4.1.3 | | | | | | | |
| S11 | Powiększenie 200% i 400%, odstępy tekstu | brak przewijania w poziomie (poza tabelą porównania), nic nie ginie | 1.4.4, 1.4.10, 1.4.12 | | | | | | | |
| S12 | `forced-colors` | widoczny focus, ikony, zaznaczone filtry i warianty | 1.4.11 | | | | | | | |
| S13 | `prefers-reduced-motion` | brak animacji i płynnego przewijania | 2.3.3 | | | | | | | |
| S14 | Pomoc i strona „Dostępność” | link w stopce na każdej stronie, w tym samym miejscu; kontakt i czas odpowiedzi | 3.2.6 | | | | | | | |

## Znalezione problemy

| # | Scenariusz / konfiguracja | Opis | Kryterium | Priorytet (blokuje / przed wydaniem / backlog) | Zadanie |
|---|---|---|---|---|---|
| | | | | | |

## Decyzja

- [ ] Brak problemów blokujących — wydanie dopuszczone.
- [ ] Problemy blokujące — wydanie wstrzymane do poprawy.

Podpis: `<imię i nazwisko>`, `<data>`
