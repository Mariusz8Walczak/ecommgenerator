# ADR-004 — Stack fabryki

- **Status:** proposed
- **Data:** 2026-12-08

## Decyzja
| Obszar | Wybór | Dlaczego |
|---|---|---|
| Monorepo | pnpm workspaces | już używane w innych projektach; szybkie, ścisłe lockfile |
| Język | TypeScript strict, Node 22 (`.nvmrc`) | jeden język dla wizarda, CLI i rdzenia |
| Schemat | Zod → JSON Schema (`zod-to-json-schema`) | walidacja w runtime + generowanie formularza + podpowiedzi w edytorze YAML |
| YAML | `yaml` (eemeli) | zachowuje komentarze, deterministyczny stringify |
| Szablony | Eta | szybkie, bez magii, działa bez DOM, łatwe partiale |
| Hash | SHA-256 z `node:crypto` po kanonicznym JSON | standard |
| Testy | Vitest + snapshoty katalogów | szybkie, wspiera golden files |
| Wizard | Vite + React + mały serwer Node (Hono) wołający `generator-core` (Q13, propozycja; alternatywa Next.js) | lokalne narzędzie, spójne z czystym Reactem storefrontu |
| Storefront | React Router v7 (SSR) + CSS Modules + tokeny CSS (ADR-006, Q11/Q12) | czysty React, SSR dla SEO |
| CLI | commander | proste |
| Lint | ESLint + reguła `no-restricted-syntax` na `Date.now`, `new Date()`, `Math.random`, `process.env` w `packages/*` | pilnuje determinizmu |

## Konsekwencje
Adaptery platform PHP (Woo, Shopware) generują pliki konfiguracyjne i skrypty w swoich językach, ale sam adapter jest w TS.
