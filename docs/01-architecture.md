# 01 — Architektura

## Repozytoria (ADR-001)

| Repo | Zawartość | Kto tworzy |
|---|---|---|
| `ecommgenerator` (to repo) | wizard, CLI, rdzeń generatora, adaptery, storefront-kit, klienci platform, szablony React, rejestr, startery, skille fabryki, PRD | ręcznie |
| `shop-<slug>` (po jednym na sklep, lokalnie w `D:/projekty/ecomm-shops/`) | backend platformy + storefront React (wkopiowany szablon) + manifest + lock + docs + skille sklepu | generator |
| `woodmart-lab` (`D:/projekty/woodmart-lab`) | lokalny WordPress + WooCommerce + WoodMart — **tylko materiał referencyjny** do projektowania presetów (ADR-006) | ręcznie |

Repo sklepu **nie zależy** od repo fabryki w runtime. Zależy tylko przez `ecomm.lock.json` (wersja generatora, wersje szablonów, hashe), co pozwala odtworzyć wynik i zrobić upgrade. Na razie wszystko lokalnie (ADR-001, Q4).

## Model sklepu: backend + wspólny storefront (ADR-006)

```
            storefront/ (React Router v7, SSR)
            ├─ src/template/   szablon atelier + preset   ← generated (vendoring z fabryki)
            ├─ src/kit/        typy domeny, CommerceClient ← generated
            ├─ src/commerce/   klient wybranej platformy   ← generated
            ├─ src/tokens.css  tokeny marki z manifestu    ← generated
            └─ src/overrides/  podmiany komponentów        ← user
                     │ CommerceClient
     ┌───────────────┼────────────────┬──────────────────┐
 WooCommerce      Medusa v2        Shopify          Shopware 6
 Store API        Store API        Storefront API   Store API
```

Adapter platformy odpowiada za backend (provisioning, ustawienia, moduły, import) i za klienta `CommerceClient`. Szablony nie wiedzą, na jakiej platformie działają; funkcje, których platforma nie ma, są ukryte przez `capabilities`.

## Struktura repo fabryki

```
ecommgenerator/
├─ apps/
│  ├─ wizard/              kroki formularza, podgląd briefu, przycisk "Generuj" (Q13: Vite+React lub Next.js)
│  └─ cli/                 `ecomm validate|recommend|generate|verify|publish|list`
├─ packages/
│  ├─ manifest/            Zod schema, JSON Schema export, canonicalize(), hash()
│  ├─ registry/            loader i walidacja plików z /registry
│  ├─ recommender/         scoring platform i szablonów (czyste funkcje)
│  ├─ generator-core/      pipeline: validate → resolve → plan → render → write → lock
│  ├─ docs-gen/            brief, PRD, migracja, launch checklist (Eta)
│  ├─ taskplan/            manifest → taskplan.json (anchor/epics/issues, EN)
│  ├─ storefront-kit/      typy domeny, CommerceClient, capabilities, mock client, testy kontraktowe
│  ├─ commerce-clients/    woocommerce | medusa | shopify | shopware
│  └─ adapters/            woocommerce | medusa | shopify | shopware (backend + plan plików)
├─ templates/
│  └─ atelier/             komponenty React, układy stron, presets/<id>/ (tokeny + home.json)
├─ registry/
│  ├─ platforms/*.yaml     możliwości, koszty, ograniczenia platform
│  ├─ templates/*.yaml     szablony i presety: nisze, typy stron, wymagane capabilities
│  ├─ modules/*.yaml       funkcje sklepu (płatności, dostawy, B2B…) → implementacja per platforma
│  └─ rules/*.yaml         reguły rekomendacji
├─ starters/
│  ├─ storefront/          powłoka React Router v7
│  └─ <platform>/          backend: docker-compose, provisioning, konfiguracja (Eta)
├─ fixtures/
│  ├─ manifests/*.yaml     wzorcowe wkłady
│  └─ snapshots/<name>/    oczekiwany output (golden files)
├─ docs/                   ta dokumentacja
└─ .claude/skills/         skille fabryki
```

## Przepływ

```mermaid
flowchart LR
  W[Wizard] -->|zapisuje| M[ecomm.manifest.yaml]
  C[CLI / ręczny YAML] --> M
  M --> V[validate + canonicalize]
  V --> R[recommender<br/>platforma + szablon]
  R -->|decyzja zapisana w manifeście| V
  V --> P[plan: drzewo plików]
  P --> AD[adapter platformy]
  P --> DG[docs-gen]
  P --> TP[taskplan]
  AD & DG & TP --> RN[render Eta]
  RN --> O[(shop-slug/)]
  O --> L[ecomm.lock.json]
  O -. gh repo create .-> GH[(GitHub)]
  TP -. skill ecomm-taskmanager-sync .-> TM[(task-manager)]
```

### Kroki pipeline'u

1. **validate** — Zod; błędy ze ścieżką i komunikatem po polsku.
2. **canonicalize** — sortowanie kluczy i list z natury nieuporządkowanych, normalizacja (trim, lowercase slugów, waluty ISO, kraje ISO-3166), wypełnienie domyślnych wartości. Wynik zapisywany do repo sklepu jako `ecomm.manifest.yaml`.
3. **recommend** — jeśli `platform.choice` lub `template.choice` = `auto`, rekomender wybiera i *zapisuje wybór do manifestu* z polem `decidedBy: recommender@<wersja>`. Od tej chwili decyzja jest wejściem, nie obliczeniem.
4. **resolve** — moduły z manifestu → konkretne pluginy/aplikacje/pakiety dla platformy (z `registry/modules`). Brak implementacji modułu na platformie = błąd z sugestią innej platformy.
5. **plan** — lista plików do wygenerowania (ścieżka, szablon, kontekst). Czysta funkcja, testowana snapshotem.
6. **render** — Eta, bez dostępu do sieci i zegara.
7. **write** — zapis z normalizacją końców linii (LF) i kodowania (UTF-8 bez BOM).
8. **lock** — `ecomm.lock.json`: wersje + SHA-256 manifestu i każdego wygenerowanego pliku.

Kroki z efektami ubocznymi (git init, `gh repo create`, docker up, import danych, wgranie taskplanu) są **poza** pipeline'em, w osobnych komendach — nie wpływają na wynik generowania.

## Repo sklepu (wynik)

> Stan w generatorze 0.1.0 (ADR-008): storefront i wkopiowane pakiety tworzą workspace pnpm — `storefront/`, `packages/storefront-kit/`, `packages/template-atelier/`, `pnpm-lock.yaml`; `infra/` i kod platformy dojdą z adapterami.

```
shop-<slug>/
├─ ecomm.manifest.yaml        kanoniczny wkład
├─ ecomm.lock.json            wersje i hashe
├─ CLAUDE.md                  zasady pracy w tym sklepie
├─ .claude/skills/            skille sklepu (platforma, migracja, launch)
├─ docs/
│  ├─ 00-brief.md             opis projektu (to, co wizard pokazuje "od razu")
│  ├─ 01-prd.md               PRD sklepu
│  ├─ 02-architecture.md      platforma, moduły, integracje
│  ├─ 03-data-migration.md    co i skąd przenosimy, mapowania, przekierowania
│  ├─ 04-content-plan.md      strony, kategorie, treści do przygotowania
│  └─ 05-launch-checklist.md  prawo, SEO, analityka, płatności, testy
├─ taskplan.json              anchor/epics/issues do task-managera
├─ infra/                     docker-compose, .env.example
└─ <kod platformy>            np. wp-content/ + scripts/provision.sh dla Woo
```

## Integracja z task-managerem

Generator **nie woła** task-managera — produkuje `taskplan.json` (deterministycznie). Wgranie robi agent przez skill `ecomm-taskmanager-sync` (MCP), który zapisuje zwrócone humanId z powrotem do `taskplan.state.json`, żeby ponowny sync nie dublował zadań. Fabryka sama ma projekt `ecommgen` w task-managerze.
