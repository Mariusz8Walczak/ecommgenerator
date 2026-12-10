---
marp: true
paginate: true
size: 16:9
title: How I build — AI-first, end to end
---

<!--
Deck pod rolę: Senior Fullstack Engineer (AI-first; Python, React, AWS; płatności / chargebacki; webhooki; ownership A–Z).
Format Marp (.md). Eksport: npx @marp-team/marp-cli pitch-senior-fullstack.md --pdf
Zasada: rozróżniamy BUILT (jest w repo, da się pokazać) i NEXT (zaprojektowane w PRD/ADR, w budowie). Nie mówimy „done” o rzeczach z NEXT.
[CONFIRM] = fakt do potwierdzenia przez Ciebie przed wysłaniem.
-->

# How I build: AI-first, end to end

**Mariusz Walczak** — Senior Fullstack Engineer

From a one-file spec to a running, tested, documented system — with AI agents doing the typing and me owning the judgment.

GitHub: `github.com/Mariusz8Walczak` · `[CONFIRM: e-mail / LinkedIn]`

<!-- 20 sekund. Jedno zdanie o sobie, potem od razu do dowodów. -->

---

## What I'll show

1. **Ecommgenerator** — a factory that generates complete e-commerce repositories from a manifest
2. **Three headless storefronts** it produced — electronics, jewelry, grocery (US market)
3. **How I run AI agents** — roles, guardrails, and where AI is deliberately *not* allowed
4. **Payments that defend the merchant** — a Python Stripe payment app for Saleor, webhooks, disputes

<!-- Ustaw oczekiwania: pokażę system i sposób pracy, nie slajdy o sobie. -->

---

## The factory: manifest in, repository out

```
ecomm.manifest.yaml ─► recommender ─► generator ─► shop-<slug>/
  one YAML file        rules + written   templates     storefront/  React SSR
                       justification     no LLM        backend/     provisioning, import
                                                       docs/        brief, PRD, launch checklist
                                                       taskplan.json  tasks for the tracker
                                                       ecomm.lock.json  provenance of every file
```

**BUILT:** Zod manifest schema → JSON Schema · rule-based platform & template recommender · generator with lock file and `verify` (regenerate + diff = 0) · golden snapshot tests · 4 platforms in the registry (WooCommerce, Shopify, Medusa, Shopware)

<!-- Kluczowe: to nie jest szablon do skopiowania, tylko system z kontraktami. -->

---

## Deterministic on purpose

> Same manifest + same generator version + same registry version ⇒ **byte-identical output**.

- No clock, randomness, environment variables or network in the generation path — enforced by tests
- **No LLM in the generation path.** AI writes the *factory*; the factory itself is plain, reviewable code
- Any change to output = semver bump + updated snapshots (a rule, not a habit)

**Why it matters for payments work:** the same instinct — idempotency, reproducibility, explicit state — is what keeps webhook pipelines and money movements correct.

<!-- Most do domeny: idempotencja i powtarzalność to podstawa obsługi webhooków i zwrotów. -->

---

## Integrations: digging under the hood

| Integration | What I did | Evidence |
|---|---|---|
| Shopify Admin GraphQL `2026-10` | idempotent provisioning, product import via `productSet`, throttling handling | every GraphQL operation **validated against the live schema** by introspection; a fake Admin API models upserts, `THROTTLED`, publications |
| WooCommerce + PayU | payment gateway plugin + a **fake PayU server** for tests | tests run offline, no sandbox flakiness |
| InPost lockers | checkout locker selection compatible with the official plugin | committed history |
| Medusa v2 | backend starter, versions pinned and traced to the upstream template | `starters/medusa/README.md` |

Pattern: **read the real contract, build a faithful fake, test failure modes** (throttling, duplicates, partial failures) — not just the happy path.

<!-- To jest odpowiedź na „curiosity about how things work internally”. -->

---

## Three storefronts, one engine

| Store | Preset | Market | What it demonstrates |
|---|---|---|---|
| **Voltaic Supply** — electronics | `circuit-spec` | US + EU | spec filters, compare, market-aware legal info (FCC/Prop 65 ↔ CE/GPSR/USB-C charger label) |
| **Maison Aurel** — jewelry | `lumen-editorial` | US | editorial lookbook, FTC jewelry disclosures |
| **Greenfold Market** — grocery | `harvest-fresh` | US | allergen "free from" filters, delivery windows, buy again |

**BUILT:** pure React + React Router v7 SSR storefront, one `CommerceClient` contract for every backend, presets as data, mock mode that runs offline.
**NEXT:** live Shopify stores, compliance components, recommendations, WCAG 2.2 AA CI gate — specified in PRD-012…015.

<!-- Uczciwie: front działa na danych mock; podłączenie do prawdziwych sklepów jest w toku. -->

---

## How I run AI agents

| Practice | How it works |
|---|---|
| **Spec first** | every component has a PRD with numbered requirements (`FR-012-05`); decisions in ADRs (13 so far) |
| **Skills as team knowledge** | project skills encode platform facts, the determinism check, PRD style, adapter authoring — agents load them before touching code |
| **Role separation** | a task tracker (MCP server) with planner · implementer · reviewer · deployer roles; **no self-review**, enforced server-side; epics reviewed as a whole |
| **Parallel sessions** | several agent sessions work the same repo on separate areas and coordinate by message |
| **Guardrails** | secrets never in the manifest (names only), outward actions need explicit approval, tests and snapshots gate every change |

AI writes most of the code. **I own the architecture, the contracts and the "is this actually correct?"**

<!-- [CONFIRM] Jeśli tracker MCP to Twój własny serwer — powiedz to wprost, to mocny punkt (budowa narzędzi dla agentów). Dodaj inne swoje agenty/projekty AI, które chcesz pokazać. -->

---

## Where AI is *not* allowed — and why

| Place | Rule | Reason |
|---|---|---|
| Generation path | no LLM | output must be reproducible and auditable |
| Legal / compliance data | rules in a versioned registry, sources listed with verification status | AI summaries are a starting point, not an authority |
| Money movements | (next project) explicit state machine, idempotency keys, human approval for evidence submission | a wrong refund is a real loss |

Pragmatic AI-first = **AI for speed, determinism and tests for correctness.**

---

## Payments that defend the merchant

Voltaic Supply runs live on **Saleor (Python/Django)** with the same React storefront, paid through **my Python Stripe payment app**.

```
storefront ─► Saleor ──sync webhooks──► saleor-stripe-payments (FastAPI) ──► Stripe
                 ▲                              │  ▲
                 └──── transactionEventReport ──┘  └── Stripe webhooks: payments, refunds,
                                                       disputes, early fraud warnings
```

- Signature verification on both sides (Saleor JWS, Stripe-Signature), idempotency by event id and Stripe idempotency keys
- Explicit state machine, out-of-order safe, retries + dead letters with replay
- Disputes and fraud warnings land on the order; auto-refund only for unshipped orders; evidence submitted only by a human
- Statement descriptor with order number → fewer "I don't recognize this charge" disputes
- Deployed with Docker Compose + Caddy on my own server

229 tests, 93 % coverage (domain 100 %); `make demo` replays dispute → chargeback and fraud warning → auto-refund against local Saleor with a Stripe simulator.

`[MEASURE: live URL · real Stripe test mode · dispute on order screenshot]`

<!-- ADR-014. Repo: saleor-stripe-payments, voltaic-live. Mówić tylko o tym, co agent potwierdził w raporcie. -->

---

## How I'd work with you

- **Own it A–Z:** spec → design decision → implementation → tests → rollout → monitoring
- **Ask early, in writing:** open questions are listed in every PRD, with my recommendation
- **Make trade-offs explicit:** every ADR lists the options I rejected and the cost of the one I chose
- **Leave the system better documented than I found it**

**Links:** `github.com/Mariusz8Walczak/shop-voltaic-supply` · `github.com/Mariusz8Walczak/saleor-stripe-payments` · `github.com/Mariusz8Walczak/voltaic-live`

**Questions?**
