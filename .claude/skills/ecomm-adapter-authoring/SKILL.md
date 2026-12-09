---
name: ecomm-adapter-authoring
description: Build or change a platform adapter (WooCommerce, Medusa, Shopify, Shopware) - backend starter in starters/<platform>, provisioning scripts, module resolution, the platform's CommerceClient in packages/commerce-clients, file planning with generated vs user-owned files, and shop-level skills. Use for any work in packages/adapters, packages/commerce-clients or starters/<platform>.
---

# Adaptery platform

Specyfikacje: PRD-006 (Woo, wzorzec), PRD-008 (Medusa), PRD-009 (Shopify), PRD-010 (Shopware). Front: PRD-011. Wiedza platformowa: skille `ecomm-platform-*`.

Adapter = **backend + klient**. Front (storefront React) jest wspólny i adapter go nie zmienia (ADR-006).

## Interfejs (PRD-003 FR-003-03)
```ts
export interface PlatformAdapter {
  id: 'woocommerce' | 'medusa' | 'shopify' | 'shopware';
  version: string;
  capabilities: Capabilities;                                         // co platforma wspiera (wishlist, compare, b2bPrices…)
  resolveModules(m: Manifest, registry: Registry): ResolvedModules;   // błąd, gdy moduł bez implementacji
  plan(m: Manifest, r: ResolvedModules): PlannedFile[];               // backend + wpięcie klienta, posortowane, czyste
  templatesDir: string;                                               // starters/<id>
  postGenerateSteps(m: Manifest): SideEffectStep[];                   // opis, nie wykonanie
}
```

## Zasady
1. `plan()` jest czystą funkcją. Żadnego I/O poza odczytem szablonów przez core.
2. Każdy plik ma `owner`: `generated` (nadpisywany, w verify) albo `user` (seed). Konfiguracja wynikająca z manifestu, kod szablonu i klienta → `generated`. Kompozycja strony głównej, nadpisania, mapowanie importu → `user`.
3. Wszystkie zależności przypięte; startery mają lockfile (`composer.lock`, `pnpm-lock.yaml`).
4. Sekrety tylko w `.env.example` jako nazwy. Sole/klucze/access keys tworzy provisioning.
5. Provisioning idempotentny.
6. **Klient platformy** przechodzi wspólne testy kontraktowe `CommerceClient` (fixture'y odpowiedzi, bez sieci). Funkcja, której platforma nie ma → `capabilities: false`, nigdy wyjątek w UI.
7. Checkout headless dla modułów PL (płatność przez redirect, wybór paczkomatu) — strategia opisana w kliencie i w `docs/02-architecture.md` sklepu.
8. Repo sklepu dostaje skille: `shop-<platform>-ops`, `shop-storefront`, `shop-data-migration`, `shop-launch`.
9. Nowy plik w starterze ⇒ nowy wpis w snapshotach ⇒ `ecomm-determinism-check`.

## Definicja gotowości adaptera
- Fixture platformy generuje się, `verify` = 0.
- Na czystej maszynie: od klonu do produktu w koszyku na `atelier` według README sklepu (zmierz czas, wpisz do PRD).
- Testy kontraktowe klienta zielone.
