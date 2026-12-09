# Ecommgenerator

Fabryka sklepów internetowych. Z jednego, ustrukturyzowanego wkładu (**manifestu**) powstaje osobne repozytorium z działającym sklepem: backend na wybranej platformie + nasz storefront w czystym React, opis projektu (brief + PRD), plan zadań w task-managerze i dokumentacja wdrożenia.

```
Wizard (UI)  ─┐
              ├─►  ecomm.manifest.yaml  ─►  generator  ─►  shop-<slug>/  (lokalnie: D:/projekty/ecomm-shops/)
CLI / YAML   ─┘         (wkład)            (deterministyczny)     ├─ backend/     WooCommerce | Medusa | Shopify | Shopware
                                                                   ├─ storefront/  React, szablon atelier + preset
                                                                   └─ docs/, taskplan.json → task-manager
```

**Zasada nadrzędna: ten sam manifest + ta sama wersja generatora = ten sam wynik, bajt w bajt.** Szczegóły: [docs/02-determinism.md](docs/02-determinism.md).

## Platformy (backend) — front zawsze wspólny (ADR-006)

| Platforma | Tryb | Poziom automatyzacji |
|---|---|---|
| WooCommerce | self-hosted (Docker, WP-CLI), Store API | pełny — pierwszy adapter |
| Medusa v2 | self-hosted (Node), Store API | pełny |
| Shopify | SaaS, Storefront API + checkout Shopify | wysoki, aplikacje ręcznie |
| Shopware 6 | self-hosted (Docker), Store API, B2B | pełny (ADR-007, zamiast Salesforce) |

## Szablony

Własne szablony React wzorowane na wzorcach UX motywu WoodMart (bez kopiowania jego kodu i zasobów). Pierwszy szablon: `atelier` z presetami branżowymi. Katalogi dem i mapowanie na presety: [WoodMart](docs/reference/woodmart-demos.md), [Wokiee](docs/reference/wokiee-demos.md).

Gotowe presety (na danych testowych, mock client): `hearth-classic` (meble), `press-juice` (soki tłoczone), `thread-campaign` (moda), `lumen-editorial` (biżuteria, zegarki), `circuit-spec` (elektronika), `harvest-fresh` (żywność świeża). Podgląd: `STOREFRONT_PRESET=<id> pnpm storefront:dev`.

Poza zakresem fabryki (decyzja 2026-12-08): alkohol, wyroby tytoniowe i fajki wodne, CBD — zastąpione napojami bezalkoholowymi i ziołami.

## Mapa dokumentacji

| Plik | Po co |
|---|---|
| [docs/00-vision.md](docs/00-vision.md) | cel, zakres, czego nie robimy |
| [docs/01-architecture.md](docs/01-architecture.md) | komponenty, repozytoria, przepływ danych |
| [docs/02-determinism.md](docs/02-determinism.md) | kontrakt powtarzalności |
| [docs/03-intake-data-spec.md](docs/03-intake-data-spec.md) | **jakie dane są potrzebne** |
| [docs/04-roadmap.md](docs/04-roadmap.md) | fazy, kolejność, od czego zaczynamy |
| [docs/05-open-questions.md](docs/05-open-questions.md) | decyzje podjęte i otwarte |
| [docs/06-glossary.md](docs/06-glossary.md) | słownik pojęć |
| [docs/prd/](docs/prd/) | PRD każdego komponentu (11) |
| [docs/adr/](docs/adr/) | decyzje architektoniczne (7) |
| [.claude/skills/](.claude/skills/) | skille dla agentów |

## Uruchomienie

```bash
pnpm i
pnpm test               # testy: manifest, rejestr, rekomender, generator (golden snapshots w fixtures/snapshots), storefront-kit, atelier
pnpm storefront:dev     # sklep demonstracyjny (meble): http://localhost:5180
STOREFRONT_PRESET=press-juice pnpm storefront:dev   # podgląd presetu soków
pnpm storefront:build   # build produkcyjny SSR
```

| Katalog | Co jest |
|---|---|
| `packages/storefront-kit` | typy domeny (w tym informacje o żywności i kaucja), `CommerceClient`, klient-atrapa z katalogami mebli i soków |
| `templates/atelier` | szablon React: komponenty, sekcje strony głównej, strony, presety (6 startowych, po jednym na rodzinę) |
| `starters/storefront` | powłoka React Router 7 (SSR) — w repo sklepu część plików jest generowana z manifestu |

## Generator — jak użyć

Pipeline działa end-to-end na kliencie testowym (mock) — adaptery platform dojdą w kolejnych fazach.

```bash
pnpm ecomm validate fixtures/manifests/juice-press.yaml     # walidacja + kanonikalizacja, lista „Otwartych pytań”
pnpm ecomm recommend fixtures/manifests/juice-press.yaml    # ranking platform i presetów z punktami i regułami
pnpm ecomm recommend <manifest> --apply                     # zapis decyzji do manifestu (decidedBy: recommender@x.y.z)
pnpm ecomm generate fixtures/manifests/juice-press.yaml     # → D:/projekty/ecomm-shops/shop-<slug> (albo --out <katalog>)
pnpm ecomm generate <manifest> --dry-run                    # plan plików z hashami, bez zapisu
pnpm ecomm generate <manifest> --out <katalog> --force      # regeneracja istniejącego sklepu (pliki użytkownika zostają)
pnpm ecomm verify D:/projekty/ecomm-shops/shop-<slug>       # regeneracja w pamięci + porównanie SHA-256; exit 1 przy różnicy
pnpm ecomm schema --out manifest.schema.json                # eksport JSON Schema (= pnpm schema:export)
pnpm ecomm registry-check                                   # walidacja registry/
```

W wygenerowanym sklepie: `pnpm install && pnpm dev` (http://localhost:5180), `pnpm build`, `pnpm typecheck`.

**Co powstaje** (`shop-<slug>/`):

| Ścieżka | Właściciel | Skąd |
|---|---|---|
| `ecomm.manifest.yaml` | generated | kanoniczny manifest z zapisanymi decyzjami rekomendera |
| `ecomm.lock.json` | — | wersje generatora/rejestru/rekomendera, `manifestHash`, SHA-256 i właściciel każdego pliku |
| `docs/00-brief.md` … `05-launch-checklist.md` | generated | szablony Eta (`packages/docs-gen`) + fragmenty modułów z `registry/modules` |
| `taskplan.json` | generated | epiki = fazy, zadania z modułów, platformy i każdego `unknown` (po angielsku) |
| `storefront/` | generated | kopia `starters/storefront`; `app/lib/shop.config.ts`, `app/lib/preset-styles.ts`, `app/brand-tokens.css`, `vite.config.ts` generowane z manifestu |
| `storefront/app/overrides/components.ts`, `docs/notes/` | **user** | zapisywane raz, nigdy nie nadpisywane |
| `packages/storefront-kit/`, `packages/template-atelier/` | generated | wkopiowane z fabryki (sklep buduje się bez fabryki, ADR-001/006) |
| `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `.env.example` | generated | workspace pnpm sklepu; lockfile z `starters/shop-workspace/` |

**Zasady wyboru** (reguły, nie opinia): platforma i preset z `registry/rules/*.yaml` (punkty + powody, remis alfabetycznie po id). Branże alkohol, tytoń/fajki wodne/e-papierosy i CBD (`catalog.niche` albo `legal.regulatedProducts`) dają „poza zakresem fabryki — wymaga analizy prawnej” i generator odmawia. Główny język/waluta sklepu: `pl`/`PLN`, jeśli są w manifeście, inaczej pierwsze z posortowanej listy. Do czasu adapterów storefront używa katalogu testowego rodziny presetu (`mockCatalog` w `registry/templates/atelier.yaml`).

Windows: generuj sklepy w krótkiej ścieżce (domyślna `D:/projekty/ecomm-shops/…` jest OK) — przy ścieżkach `node_modules/.pnpm` dłuższych niż ~260 znaków `react-router build` się wywraca.

| Pakiet | Rola |
|---|---|
| `packages/manifest` | schemat Zod (sekcje A–L), `canonicalize`, `hashManifest`, JSON Schema, otwarte pytania |
| `packages/registry` + `registry/` | platformy, szablon `atelier` z presetami, moduły, nisze, reguły (`registryVersion`) |
| `packages/recommender` | punktacja reguł platform i presetów, wykluczenia, branże poza zakresem |
| `packages/docs-gen`, `packages/taskplan` | dokumenty sklepu (Eta) i `taskplan.json` |
| `packages/generator-core` | resolve → plan → render → write → lock, `verifyShop` |
| `apps/cli` | komenda `ecomm` (commander, uruchamiana przez tsx) |

## Status

Stan na 2026-12-08:
- **Fazy 1–3 (MVP).** Generator 0.2.0, rejestr 2026.12.1: manifest ze schematem i kanonikalizacją, rejestr i rekomender, generacja repo sklepu z dokumentami, taskplanem, lockiem i weryfikacją.
- **Faza 3b.** `storefront-kit`, szablon `atelier` i 8 presetów.
- **Adapter WooCommerce (pierwszy).** Działa od manifestu do zamówienia: sklep na platformie `woocommerce` dostaje `backend/` (Docker, idempotentny provisioning, mu-plugin z Omnibusem i kaucją), a storefront rozmawia z WooCommerce Store API (`packages/commerce-clients/woocommerce`).
- **Jeszcze nie:** płatność Przelewy24 z przekierowaniem, adaptery Medusa, Shopify i Shopware oraz wizard. Sklepy na tych platformach działają na danych testowych. Szczegóły: [docs/04-roadmap.md](docs/04-roadmap.md). Plan pracy: task-manager, projekt `ecommgen`.
