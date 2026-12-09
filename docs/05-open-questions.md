# 05 — Otwarte pytania i decyzje

## Rozstrzygnięte (2026-12-08)

| # | Pytanie | Decyzja | Gdzie zapisane |
|---|---|---|---|
| Q2 | Szablony „z woodcraftu” | **WoodMart** jako wzorzec UX; szablony piszemy sami **w czystym React**, wspólne dla wszystkich platform (headless) | ADR-006, PRD-011 |
| Q3 | Salesforce | Zastąpiony przez **Shopware 6** (wybór: open-source, headless Store API, B2B, UE, Symfony) | ADR-007, PRD-010 |
| Q4 | Gdzie repozytoria | **Lokalnie** (`D:/projekty/ecomm-shops/shop-<slug>`); GitHub później | ADR-001, PRD-007 |
| Q7 | Headless czy motyw | Wynika z Q2: **zawsze headless** — nasz storefront React | ADR-006 |

## Odłożone

| # | Pytanie | Status |
|---|---|---|
| Q1 | Sklep pilotażowy — co sprzedaje, URL | **Na koniec** (faza 11). Do tego czasu syntetyczne fixture'y, m.in. `woo-furniture`. |

## Otwarte — z moją rekomendacją (wystarczy „OK”)

| # | Pytanie | Rekomendacja | Wpływa na |
|---|---|---|---|
| Q5 | Wizard: tylko dla Ciebie czy także link dla klienta? | v1 lokalnie; formularz dla klienta (sekcje A–F) w v2 | auth, hosting wizarda |
| Q6 | Hosting produkcyjny | Docker Compose jako jedyny format; produkcja poza generatorem | startery |
| Q8 | Teksty przez LLM w v1? | Nie; v2 jako `ecomm enrich` z zapisem do repo (ADR-003) | faza 10 |
| Q9 | Język dokumentów sklepu | polski, pole `delivery.docsLanguage` | docs-gen |
| Q10 | Taskplan sklepu automatycznie do task-managera? | Tak, osobną komendą/skillem, za potwierdzeniem | skill sync |
| Q11 | Powłoka storefrontu: **React Router v7** (SSR, Vite, ta sama baza co Shopify Hydrogen) czy Next.js? Komponenty są czystym Reactem w obu przypadkach | React Router v7 | ADR-006, PRD-011 |
| Q12 | Style: CSS Modules + tokeny CSS czy Tailwind? | CSS Modules + tokeny (mniej zależności, łatwy vendoring, pełna kontrola) | PRD-011 |
| Q14 | Dodać importery migracji z PrestaShop, Shoper, IdoSell, Magento (wspólny format pośredni)? | Tak — największa luka na rynku PL (`07-ecosystem-coverage.md`) | rejestr `migration-sources/`, nowy PRD |
| Q15 | Dodać moduły towarzyszące: BaseLinker, Payload CMS, Meilisearch, imgproxy; KSeF jako wymóg modułów faktur? | Tak, jako opcjonalne moduły rejestru | rejestr modułów |
| Q16 | 5. backend (PrestaShop / Sylius) teraz? | Nie — decyzja przy pierwszym kliencie, który go potrzebuje | ADR |
| Q13 | Wizard też w czystym React (Vite) zamiast Next.js, dla spójności? | Tak — wizard to lokalne narzędzie, wystarczy Vite + mały serwer Node (Hono) wołający generator | ADR-004, PRD-005 |
