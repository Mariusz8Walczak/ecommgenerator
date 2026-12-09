# 04 — Roadmapa i kolejność prac

Kolejność wynika z zależności: **wszystko zależy od manifestu**, a dokumenty dają wartość wcześniej niż kod sklepu. Pilot (realny sklep) definiujemy **na końcu** (Q1) — do tego czasu pracujemy na syntetycznych fixture'ach.

| Faza | Cel | Wynik (Definition of Done) | Zależy od |
|---|---|---|---|
| **0. Decyzje** | domknąć pytania | Q2–Q4 rozstrzygnięte ✔, ADR-001–007 zaakceptowane, Q1 odłożone na koniec | — |
| **1. Fundament** | monorepo + manifest | `packages/manifest` (Zod, JSON Schema, canonicalize, hash), fixture'y syntetyczne (`minimal`, `woo-furniture`, `b2b-medusa`, `b2b-shopware`, `shopify-basic`), CI, lint determinizmu | 0 |
| **2. Rejestr + rekomender** | wybór platformy/szablonu | `registry/` (4 platformy, moduły PL, szablon `atelier` z presetami), `ecomm recommend` z uzasadnieniem | 1 |
| **3. Generator dokumentów** | „opis projektu od razu” | `ecomm generate` → brief, PRD, migracja, checklista, `taskplan.json`, lock; `ecomm verify` = 0; sync do task-managera | 1, 2 |
| **3b. Storefront React** | wspólny front | `storefront-kit` + kontrakt `CommerceClient`, powłoka React Router v7, szablon `atelier` z presetami `furniture`/`fashion`/`minimal` na mockowym kliencie, **spike checkoutu headless** (P24/PayU + InPost) na Woo | 1 |
| **4. Wizard** | UI na tym samym rdzeniu | PRD-005; kroki A–L, ranking platform i szablonów z podglądem presetów, podgląd briefu | 3 |
| **5. Adapter WooCommerce** | pierwszy działający sklep | backend Woo w Dockerze + provisioning + import + klient Store API + `atelier` | 3, 3b |
| **6. Bootstrap lokalny** | repo sklepu | `ecomm publish` (lokalnie, `D:/projekty/ecomm-shops/`), `ecomm list`, `pnpm check` w sklepie | 3 |
| **7. Adapter Medusa** | druga platforma | backend Medusa + klient + ten sam `atelier` | 5 |
| **8. Adapter Shopify** | SaaS | Storefront API + checkout Shopify + import Admin API | 5 |
| **8b. Showcase Shopify (US)** | 3 publiczne sklepy na rekrutację | PRD-012–015: rynek US + profil UE dla elektroniki, compliance jako dane, rekomendacje, WCAG 2.2 AA w CI, 3 repa publiczne z demo (`docs/showcase/`) | 8, 3b |
| **8c. Sklep na żywo (Medusa + AWS)** | Voltaic Supply publicznie, płatności i spory | PRD-016: Medusa v2 + Stripe (test) na AWS (CDK, ECS, RDS), usługa `dispute-sentinel` (Python, Lambda, SQS), widżet sporów w adminie | 7, 8b |
| **9. Adapter Shopware** | mid-market/B2B | Shopware 6 w Dockerze + Store API + B2B | 5 |
| **10. Enrichment** (opcja) | teksty | `ecomm enrich` z zapisem do `content/` | 3 |
| **11. Pilot** | realny sklep | Q1 rozstrzygnięte, wkład wg `03-intake-data-spec.md`, sklep wygenerowany i odebrany | 5 (+ platforma pilota) |

## Stan realizacji (2026-12-08)

| Faza | Status | Co jest | Czego brakuje |
|---|---|---|---|
| 1. Fundament | ✔ MVP | `packages/manifest` (Zod, sekcje A–L z metadanymi wizarda, `canonicalize`, `hashManifest`, JSON Schema → `manifest.schema.json`, migracje v1), fixture'y `example-draft` (meble/Woo), `juice-press`, `fashion-campaign`, `alcohol-wine`; test permutacji (50 seedowanych), idempotencji i zakazu zegara/losowości/env w `packages/*` | lint ESLint, CI, fixture'y `b2b-medusa`, `b2b-shopware`, `minimal` |
| 2. Rejestr + rekomender | ✔ MVP | `registry/` (4 platformy, 10 modułów, szablon `atelier` z 8 presetami, słownik nisz z branżami poza zakresem, 20 reguł platform + 4 presetów, `registryVersion` 2026.12.1), `packages/registry`, `packages/recommender`, `ecomm recommend [--apply]` | pozostałe moduły z PRD-002 (PayU, BLIK, DPD, GA4/GTM, Google Merchant, B2B, wielojęzyczność), przypięte wersje wtyczek (przy adapterach) |
| 3. Generator dokumentów | ✔ MVP | `ecomm generate|verify`, `packages/generator-core` (plan → render → write → lock), `packages/docs-gen` (6 dokumentów, Eta), `packages/taskplan`, repo sklepu z wkopiowanym storefrontem, który się instaluje i buduje; golden snapshots w `fixtures/snapshots/` | `ecomm upgrade`, `ecomm publish`, sync do task-managera (skill), `taskplan.state.json` |
| 3b. Storefront React | w toku | `storefront-kit`, `atelier`, presety na mocku | spike checkoutu headless |
| 4–11 | — | — | — |

## Od czego zaczynamy — teraz

1. **Akceptacja ADR** (ECOMMGEN-3) — szczególnie ADR-006 (React + powłoka React Router v7).
2. **Faza 1**: monorepo + schemat manifestu. Równolegle można ruszyć **3b** (storefront-kit i komponenty na mockowym kliencie) — nie zależy od generatora.
3. Pierwsza „wow”-chwila: faza 3 (manifest → repo z briefem, PRD i zadaniami). Druga: faza 5 (ten sam manifest → działający sklep Woo z frontem `atelier`).

## Plan w task-managerze

Projekt `ecommgen`: anchor „Ecommgenerator v1” → epiki = fazy. „Co dalej” = `list_issues(status: BACKLOG, onlyUnblocked: true)`.
