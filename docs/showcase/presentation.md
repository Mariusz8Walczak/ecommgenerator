---
marp: true
paginate: true
size: 16:9
title: One engine. Three stores.
---

<!--
Format: Markdown zgodny z Marp (slajdy rozdzielone `---`, notatki prelegenta w komentarzach HTML).
Podgląd: rozszerzenie „Marp for VS Code”; eksport: `npx @marp-team/marp-cli presentation.md --pdf` (lub --pptx).
Czyta się też jako zwykły .md. Wartości [MEASURE] uzupełniamy z CI po zbudowaniu sklepów — nie wpisujemy liczb z głowy.
Źródło treści: presentation-storyline.md, PRD-012–015, ADR-009–012.
-->

# One engine. Three stores.

**A factory that generates production-grade, accessible, compliant headless Shopify storefronts — from a single manifest.**

| Store | Market | Demo | Repo |
|---|---|---|---|
| Voltaic Supply — electronics | US + EU | [MEASURE: URL] | [MEASURE: URL] |
| Maison Aurel — jewelry | US | [MEASURE: URL] | [MEASURE: URL] |
| Greenfold Market — grocery | US | [MEASURE: URL] | [MEASURE: URL] |

<!-- Otwarcie: „Nie zbudowałem trzech sklepów. Zbudowałem system, który je produkuje — te trzy są dowodem.” -->

---

## The problem

A store that is **fast, accessible and legally compliant** usually takes months — and every agency builds it differently.

- **3,117** website accessibility lawsuits under ADA Title III in US federal courts in 2025
- **WCAG 2.2 AA** — the bar for the US (de facto) and the EU (European Accessibility Act, since June 2025)
- One pair of headphones needs **different legal information** in the US (FCC, Prop 65, warranty) and in the EU (GPSR, CE, USB-C charger label, energy label)

<!-- Liczba pozwów: Seyfarth Shaw via Level Access / ABA (docs/reference/compliance-us-eu.md). Nie mówić, że to porada prawna. -->

---

## Manifest in, repository out

```
ecomm.manifest.yaml ──► recommender ──► generator ──► shop-<slug>/
   (one YAML file)      (rules, not      (templates,     ├─ storefront/   React SSR
                         opinions)        no LLM)        ├─ scripts/      import, jobs
                                                         ├─ docs/         brief, PRD, launch checklist
                                                         ├─ taskplan.json tasks for the tracker
                                                         └─ ecomm.lock    what produced every file
```

- Platform and template chosen by **rules with a written justification** (points + rules that fired)
- The output is a **complete repository**: code, documentation and a task plan

<!-- ADR-002 manifest-first, ADR-005 rule-based recommender. -->

---

## Deterministic by design

> Same manifest + same generator version + same registry version ⇒ **same bytes**.

- No hidden inputs: no clock, no randomness, no environment variables, no network in the generation path
- **No LLM in the generation path** — AI only in optional content enrichment, cached by input hash
- `ecomm verify` regenerates and diffs → **diff = 0** runs in every store's CI

`[MEASURE: verify badge screenshot]`

<!-- ADR-002, ADR-003, docs/02-determinism.md. To jest najmocniejszy argument inżynierski — zatrzymać się tu dłużej. -->

---

## Headless and platform-agnostic

```
          ┌──────────── atelier (React, React Router v7 SSR) ────────────┐
          │  presets: circuit-spec · lumen-editorial · harvest-fresh …   │
          └───────────────────────────┬──────────────────────────────────┘
                                      │  CommerceClient contract (+ capabilities)
        ┌──────────────┬──────────────┼──────────────┬──────────────┐
     Shopify      WooCommerce       Medusa        Shopware        Mock
  Storefront API   Store API       Store API      Store API    (offline demo)
```

- One storefront, many backends — every client passes **the same contract test suite**
- Features a platform lacks are hidden, never broken (capabilities)
- Checkout stays with Shopify — a deliberate trade-off

<!-- ADR-006, PRD-011. Pytanie „czemu nie Hydrogen?” — bo wiąże z jedną platformą. -->

---

## Three stores, three worlds

| | Voltaic Supply | Maison Aurel | Greenfold Market |
|---|---|---|---|
| Preset | `circuit-spec` | `lumen-editorial` | `harvest-fresh` |
| Shopper | reads spec sheets | buys a gift | has nut & sesame allergies |
| Signature feature | spec filters, compare, US ↔ EU switch | editorial lookbook, FTC jewelry disclosures | "free from" filters, delivery windows, Buy again |
| Manifest diff | `niche: consumer-electronics` | `niche: jewellery` | `niche: grocery` |

`[MEASURE: three product page screenshots]`

<!-- Pokazać, że różnice to dane w manifeście, a nie forki kodu. -->

---

## Compliance as data

Regulations live in a **versioned registry**, not in `if (country === "US")`.

| Same product, market = **US** | Same product, market = **EU** |
|---|---|
| FCC ID / SDoC | Manufacturer + EU responsible person (GPSR) |
| Prop 65 warning (when applicable) | Safety warnings in local language |
| Warranty available before purchase | CE + declaration of conformity |
| Price **excl.** tax, all mandatory fees included | Price **incl.** VAT + lowest price in 30 days |
| "Your Privacy Choices", honours GPC | Cookie consent before any tag |
| — | Charger pictogram (included? W range, USB PD) · energy label |

- Import **rejects** a product missing a blocking field for its market
- A new market = a new profile + snapshots, **zero component changes**

<!-- DEMO NA ŻYWO: ta sama karta słuchawek, przełącznik rynku. ADR-010, PRD-014. -->

---

## Accessible by default

WCAG 2.2 AA is a **CI gate**, not a promise.

| Check | Result |
|---|---|
| axe-core — Voltaic Supply: home, listing, product, cart × 375 / 1280 px, all impacts | **0 violations** (local measurement, 2026-12-10) · other stores and page types `[MEASURE]` (target: 0 serious/critical) |
| Lighthouse Accessibility — Voltaic Supply home / listing / product | **100 / 100 / 100** (local measurement, 2026-12-10) |
| Keyboard-only journey: home → category → filter → product → cart | **pass** at 375 and 1280 px, 0 console errors (local measurement, 2026-12-10) |
| Manual: NVDA, VoiceOver macOS/iOS, TalkBack, 400 % zoom, forced colors | `[MEASURE: date]` |
| Accessibility Conformance Report (VPAT 2.5 INT) | `[MEASURE: link]` |

Honest boundary: **Shopify checkout is Shopify's code** — stated in the ACR and the accessibility statement. No overlays.

<!-- 15-sekundowe nagranie VoiceOver na filtrach: ogłaszanie liczby wyników. ADR-012, PRD-015. -->

---

## Honest recommendations

The label comes from the **data source**, never from marketing.

| Source | Label |
|---|---|
| Real orders — co-purchase job | Customers also bought |
| Complementary products | Pairs well with / Complete the set |
| Compatibility rules (e.g. charger ≥ device wattage, USB PD) | Compatible accessories |
| Similarity | You may also like |
| Customer's own orders | Buy again |

- Nightly job stores **aggregates only**, pairs below a minimum support threshold are dropped — no personal data
- Demo stores use seeded test orders **and say so** on every page

<!-- ADR-011, PRD-013. „Customers also bought” nad listą podobnych produktów byłoby wprowadzaniem w błąd (FTC §5 / UCPD). -->

---

## Payments that defend the merchant — Saleor + my Python payment app

Voltaic Supply also runs on **Saleor (Python/Django, GraphQL) + Stripe (test mode)** — same `atelier` storefront, different backend — through **my own Saleor payment app** in Python.

```
storefront ─► Saleor ──sync webhooks──► saleor-stripe-payments (FastAPI) ──► Stripe
                 ▲                              │  ▲
                 └──── transactionEventReport ──┘  └── Stripe webhooks: payments, refunds,
                                                       disputes, early fraud warnings
```

- Signature verification on both sides (Saleor JWS, Stripe-Signature), **idempotent** by event id + Stripe idempotency keys
- Explicit payment state machine, out-of-order safe, retries + dead letters with replay
- Disputes and early fraud warnings land on the order; auto-refund only for unshipped orders; evidence submitted only by a human
- 229 tests, 93 % coverage (domain logic 100 %), mypy strict; `make demo` replays a partial refund → dispute → chargeback and a fraud warning → auto-refund against a local Saleor (Stripe simulator)
- Docker Compose + Caddy (automatic HTTPS), health checks, nightly Postgres backups — on my own server, no cloud lock-in

Repos: `github.com/Mariusz8Walczak/saleor-stripe-payments` · `github.com/Mariusz8Walczak/voltaic-live`

`[MEASURE: live URL · run against real Stripe test mode · p95 webhook ack]`

<!-- ADR-014 (zastępuje ADR-013: Medusa + AWS odrzucone, decyzja użytkownika 2026-12-09). Demo dziś działa na symulatorze Stripe — mówić to wprost. Live URL i Stripe test mode po wdrożeniu na serwer. -->

---

## Fast where it matters

| Metric (mobile, lab) | Target | Measured |
|---|---|---|
| Lighthouse Performance — home / listing / product | ≥ 95 | **98 / 98 / 98** (local measurement, 2026-12-10) |
| LCP — product page | < 2.0 s | **2.0 s** — target not met yet (local measurement, 2026-12-10) |
| CLS — product page | < 0.05 | **0** (local measurement, 2026-12-10) |
| INP — product page | < 200 ms | `[MEASURE]` |
| JavaScript — product page (gzip) | < 120 kB | `[MEASURE]` |
| `git clone` → running store (mock mode) | < 5 min | `[MEASURE]` |

Measured locally on Voltaic Supply (Docker image + Caddy, HTTPS on localhost, CSP on, mock mode), Lighthouse 12.8.2 mobile emulation, headless Chrome, 2026-12-10 — not yet on the public URL. Raw reports: `shop-voltaic-supply/docs/reports/2026-12-10/`.

<!-- NFR-012-01…04. Liczby lokalne (generator 0.6.1, ECOMMGEN-185); po wdrożeniu (VOLTAIC-SHOPIFY-5) zmierzyć na publicznym URL i podmienić. INP i rozmiar JS nie były mierzone. -->

---

## How the work is run

- **PRD → ADR → tasks**: every requirement has an id (`FR-012-05`) quoted by tasks
- **12 ADRs** for decisions that are hard to reverse
- Tracker roles: **planner · implementer · reviewer · deployer** — no self-review, epics reviewed as a whole
- Golden snapshots: any change to generated output is a conscious version bump

`[MEASURE: tracker board screenshot]`

<!-- docs/adr/, docs/prd/, task-manager projekt ecommgen. -->

---

## Trade-offs I made

| Decision | Why | Cost |
|---|---|---|
| Checkout stays on Shopify | security, PCI, payment methods for free | less control over checkout UX and a11y |
| No App Store apps in the showcase | everything visible is code and data | features some merchants would buy instead |
| Rules instead of ML for recommendations | explainable, private, testable | less "magic" on large catalogs |
| Compliance as a registry, not a SaaS | auditable, versioned | someone must keep the registry current |
| Generated, not hand-tuned repos | proves the factory works | adapter first, showcase second |

<!-- ADR-009…012. Rekruterzy cenią świadome kompromisy bardziej niż listę funkcji. -->

---

## What's next

- Shopware 6 adapter — mid-market and B2B
- More market profiles (UK, CA) — data only, no component changes
- External accessibility audit with disabled users (one store)
- Wizard UI on top of the same engine

<!-- docs/04-roadmap.md. -->

---

## Live demo (5 min)

1. **Electronics:** filter "USB-C PD ≥ 65 W" → headphones → switch market **US → EU** → Compatible accessories → cart → Shopify checkout
2. **Grocery:** "free from: sesame" → Buy again
3. **Terminal:** `ecomm generate showcase-jewelry.yaml --dry-run` → `ecomm verify` → diff = 0
4. **Keyboard only:** home → cart without a mouse

Fallback: recorded video `[MEASURE: link]`

---

## Links

| | Repository | Demo |
|---|---|---|
| Voltaic Supply — Shopify (factory-generated) | `github.com/Mariusz8Walczak/shop-voltaic-supply` | `[MEASURE]` |
| Voltaic Supply — Saleor live store | `github.com/Mariusz8Walczak/voltaic-live` | `[MEASURE]` |
| Saleor Stripe payment app (Python) | `github.com/Mariusz8Walczak/saleor-stripe-payments` | `make demo` (local) |
| Maison Aurel | not published yet | `[MEASURE]` |
| Greenfold Market | not published yet | `[MEASURE]` |

**Questions?**

<!--
Q&A (skrót, pełna lista w presentation-storyline.md):
- Czemu nie Hydrogen? → jeden storefront dla 4 platform (ADR-006).
- Czy checkout jest dostępny? → to kod Shopify, mówimy to w ACR.
- Skąd „Customers also bought” na demo? → seedowane zamówienia + baner „Demo store”.
- Porada prawna? → nie; katalog źródeł ze statusem weryfikacji.
- Nowy rynek? → profil w rejestrze + snapshoty.
- Gdzie AI? → tylko enrichment, poza ścieżką generowania (ADR-003).
-->
