# ADR-012 — Dostępność: WCAG 2.2 AA jako próg blokujący w CI

- **Status:** proposed
- **Data:** 2026-12-09

## Kontekst
- **USA:** ADA Title III nie ma rozporządzenia z normą techniczną dla stron prywatnych, ale sądy i ugody traktują WCAG 2.1 AA jako punkt odniesienia. W 2025 r. w sądach federalnych złożono ponad 3 tys. pozwów o dostępność stron.
- **UE:** Europejski Akt o Dostępności (dyrektywa 2019/882, w Polsce od 28.06.2025) obejmuje usługi handlu elektronicznego. Norma zharmonizowana EN 301 549 odwołuje się do WCAG 2.1 AA.
- NFR-011-02 deklaruje już WCAG 2.2 AA, ale bez mechanizmu, który to egzekwuje.

## Decyzja
Minimum dla każdego storefrontu z fabryki to **WCAG 2.2 AA**, bo obejmuje 2.1 AA, a więc oba rynki. Egzekwujemy to na trzech poziomach:
1. **przy generowaniu**: kontrast tokenów marki, wymagany `alt` przy imporcie zdjęć;
2. **automatycznie w CI**: axe-core w Playwright na każdym typie strony, zero naruszeń `serious` i `critical`; Lighthouse Accessibility = 100;
3. **ręcznie przed wydaniem**: protokół z czytnikami ekranu i klawiaturą, którego wynik to raport ACR w formacie VPAT 2.5 INT.

Granica odpowiedzialności: checkout Shopify nie jest naszym kodem. Raport ACR i deklaracja dostępności mówią to wprost. Szczegóły opisuje PRD-015.

## Rozważane opcje
| Opcja | Za | Przeciw |
|---|---|---|
| A. 2.2 AA + bramka CI + ręczny protokół + ACR (wybrana) | pokrywa ADA i EAA; mierzalne; wiarygodne | ręczny protokół kosztuje ok. 1 dzień na sklep |
| B. Tylko automaty (axe/Lighthouse) | tanio | automaty wykrywają ok. 30–40% problemów; brak ACR |
| C. Nakładka „accessibility overlay” | szybko | nie naprawia kodu; bywa przedmiotem pozwów; FTC ukarało dostawcę overlaya za wprowadzające w błąd obietnice |

## Konsekwencje
- Testy a11y są częścią `pnpm check` w repo sklepu i blokują merge.
- Każdy komponent szablonu `atelier` ma test klawiatury i snapshot drzewa dostępności.
- Raport ACR i deklaracja dostępności są artefaktami w repo (`docs/accessibility/`).
