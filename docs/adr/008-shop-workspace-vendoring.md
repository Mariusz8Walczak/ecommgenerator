# ADR-008 — Vendoring szablonu i kitu jako pakietów workspace'u pnpm w repo sklepu

- **Status:** proposed (wdrożone w generatorze 0.1.0)
- **Data:** 2026-12-08

## Kontekst
ADR-006 i PRD-011 opisują wkopiowanie szablonu i `storefront-kit` do `storefront/src/template/` i `storefront/src/kit/`. Powłoka `starters/storefront` importuje je jednak jako pakiety (`@ecomm/template-atelier`, `@ecomm/storefront-kit`, w tym eksporty `./presets/*` i `./mock`). Przepisywanie importów przy generowaniu oznaczałoby drugą wersję kodu powłoki tylko dla sklepów.

## Decyzja
Repo sklepu jest workspace'em pnpm: `packages/storefront-kit/` i `packages/template-atelier/` to kopie 1:1 katalogów fabryki (`owner: generated`, bez testów), `storefront/` to kopia startera z plikami generowanymi z manifestu (`app/lib/shop.config.ts`, `app/lib/preset-styles.ts`, `app/brand-tokens.css`, `vite.config.ts`, `package.json`, `tsconfig.json`). Lockfile workspace'u jest wspólny dla wszystkich sklepów i leży w `starters/shop-workspace/pnpm-lock.yaml`. Tokeny marki trafiają do `storefront/app/brand-tokens.css` (zamiast `src/tokens.css`), nadpisania do `storefront/app/overrides/` (`owner: user`).

## Rozważane opcje
| Opcja | Za | Przeciw |
|---|---|---|
| Pakiety workspace'u w sklepie (**wybrana**) | te same importy w fabryce i sklepie; `vite`/`tsc` działają bez zmian; sklep buduje się bez fabryki | więcej plików w repo sklepu; lockfile trzeba odświeżać przy zmianie zależności |
| Kopia do `storefront/src/template` + przepisanie importów | zgodne z pierwotnym opisem ADR-006 | transformacja kodu przy generowaniu, rozjazd powłoki fabryki i sklepu |
| Zależność od opublikowanych pakietów npm | mało plików w sklepie | wymaga rejestru pakietów i publikacji; łamie „sklep nie zależy od fabryki w runtime” |

## Konsekwencje
- `ecomm verify` wykrywa ręczne zmiany w wkopiowanych pakietach (są w locku jako `generated`).
- Zmiana zależności startera/szablonu/kitu wymaga odświeżenia `starters/shop-workspace/pnpm-lock.yaml` (test w `generator-core` to wymusza) i bumpu MINOR generatora.
- Gdy powstaną adaptery, klient platformy dojdzie jako kolejny pakiet `packages/commerce-<platforma>/` w tym samym modelu.
