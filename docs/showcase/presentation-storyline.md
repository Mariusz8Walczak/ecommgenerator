# Showcase — scenariusz prezentacji (rekrutacja)

Cel prezentacji: w 15 minutach pokazać, że autor umie zbudować **system, który produkuje sklepy**, a nie jeden sklep. Systemem jest fabryka, a trzy sklepy są dowodem. Język slajdów: angielski (rynek US). Notatki prelegenta mogą być po polsku.

Zasada: liczby na slajdach pochodzą z CI (Lighthouse, axe, `verify`), nie z deklaracji. Pola `[po pomiarze]` wypełniamy po zbudowaniu sklepów.

## Slajdy

| # | Tytuł (EN) | Jedna myśl | Dowód na slajdzie | Źródło |
|---|---|---|---|---|
| 1 | One engine. Three stores. | Trzy publiczne sklepy powstały z jednej fabryki. | 3 zrzuty stron głównych obok siebie + linki do demo | PRD-012 |
| 2 | The problem | Sklep, który jest szybki, dostępny i zgodny z prawem, zwykle zajmuje miesiące i każdy powstaje inaczej. | 3 liczby: pozwy ADA 2025 (3 117), WCAG 2.2 AA, przepisy UE i US na jednej karcie produktu | `docs/reference/compliance-us-eu.md` |
| 3 | Manifest in, repository out | Wejściem jest jeden plik YAML, wyjściem kompletne repo: kod, dokumenty, plan zadań. | diagram: manifest → recommender → generator → `shop-<slug>` | `docs/01-architecture.md` |
| 4 | Deterministic by design | Ten sam manifest daje te same bajty. Bez LLM w ścieżce generowania. | badge `ecomm verify: diff = 0`; zasady z ADR-002/003 | ADR-002, ADR-003 |
| 5 | Headless, platform-agnostic | Jeden storefront React, wiele backendów przez kontrakt `CommerceClient`. | diagram: atelier ↔ CommerceClient ↔ Shopify / Woo / Medusa / Shopware | ADR-006, PRD-011 |
| 6 | Three stores, three worlds | Elektronika, biżuteria, żywność: inne presety, ten sam silnik. | po 1 zrzucie karty produktu na sklep + fragment manifestu | `shop-briefs.md` |
| 7 | Compliance as data | Przepisy to dane w rejestrze, nie `if`-y w komponentach. | **demo:** ta sama karta słuchawek, przełącznik US ↔ EU (FCC/Prop 65 ↔ GPSR/CE/ładowarka/etykieta energetyczna) | ADR-010, PRD-014 |
| 8 | Accessible by default | WCAG 2.2 AA jako bramka CI, nie obietnica. | axe: 0 serious/critical `[po pomiarze]`; Lighthouse a11y 100; 15 s nagrania VoiceOver na filtrach; link do ACR | ADR-012, PRD-015 |
| 9 | Honest recommendations | Etykieta wynika ze źródła danych. „Customers also bought” tylko z prawdziwych zamówień. | tabela źródło → etykieta; schemat joba co-purchase z progiem prywatności | ADR-011, PRD-013 |
| 10 | Fast where it matters | Wydajność to wymaganie, nie efekt uboczny. | Lighthouse Perf `[po pomiarze]`, LCP `[po pomiarze]`, JS PDP `[po pomiarze]` kB | NFR-012-01–03 |
| 11 | How the work is run | PRD → ADR → zadania w trackerze; role planner / implementer / reviewer; bez self-review. | zrzut tablicy zadań + lista ADR | `docs/adr/`, task-manager |
| 12 | Trade-offs I made | Co świadomie zostało po stronie Shopify i dlaczego. | checkout Shopify, aplikacje App Store, granica ACR | ADR-009–012 |
| 13 | What's next | Kolejne platformy i rynki z tych samych mechanizmów. | roadmapa: Shopware, profile kolejnych rynków | `docs/04-roadmap.md` |
| 14 | Links | Repozytoria, demo, ten deck. | 3 × (repo, demo), QR | — |

## Demo na żywo (5 min, plan B: nagranie)
1. **Elektronika:** listing → filtr „USB-C PD ≥ 65 W” (liczba wyników ogłaszana) → karta słuchawek → przełącz rynek US → EU (sekcje prawne i cena się zmieniają) → „Compatible accessories” → dodaj do koszyka → przekierowanie do checkoutu Shopify.
2. **Żywność:** filtr „free from: sesame” → „Buy again” na koncie testowym.
3. **Terminal:** `pnpm ecomm generate fixtures/manifests/showcase-jewelry.yaml --dry-run` → lista plików; `pnpm ecomm verify` → diff = 0.
4. **Tylko klawiatura:** od strony głównej do koszyka bez myszy (10 s).

## Pytania, które padną, i odpowiedzi
| Pytanie | Odpowiedź (skrót) | Gdzie dowód |
|---|---|---|
| Dlaczego nie Hydrogen? | jeden storefront dla 4 platform; Hydrogen wiąże z Shopify | ADR-006 |
| Czy checkout jest dostępny? | to kod Shopify; mówimy to wprost w ACR i deklaracji | PRD-015 |
| Skąd „Customers also bought” na demo? | z seedowanych zamówień testowych, z banerem „Demo store” | ADR-011, FR-012-08 |
| Czy to porada prawna? | nie; katalog źródeł ze statusem weryfikacji, profil do zatwierdzenia przez prawnika | `docs/reference/compliance-us-eu.md` |
| Jak dodajesz nowy rynek? | nowy profil w rejestrze + reguła wyboru + snapshoty; bez zmian w komponentach | ADR-010 |
| Gdzie jest AI? | poza ścieżką generowania: tylko enrichment treści z kluczem = hash wejścia | ADR-003 |

## Forma
Deck jako Markdown: [`presentation.md`](presentation.md) (zgodny z Marp, eksport do PDF/PPTX przez `marp-cli`; decyzja użytkownika 2026-12-09: .md, nie artefakt).
