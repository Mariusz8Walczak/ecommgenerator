# starters/shop-workspace

Pliki workspace'u pnpm repo sklepu, które generator kopiuje bez zmian.

- `pnpm-lock.yaml` — lockfile workspace'u sklepu (`.`, `packages/storefront-kit`, `packages/template-atelier`, `packages/commerce-clients/woocommerce`, `storefront`).
  Nie zależy od sluga sklepu, więc jest wspólny dla wszystkich sklepów.
- `shopify/pnpm-lock.yaml` — lockfile sklepów Shopify: zamiast klienta WooCommerce jest `packages/commerce-clients/shopify`
  (`vendoredFor` / `lockfileFor` w `packages/generator-core/src/plan.ts`). Odświeżasz go tak samo, generując
  `fixtures/manifests/showcase-electronics.yaml`. Kontrakt powtarzalności
  (docs/02-determinism.md) wymaga lockfile'a w starterach.

Odświeżenie po zmianie zależności w `starters/storefront`, `templates/atelier`, `packages/storefront-kit`
albo w devDependencies fabryki (test `shop lockfile matches package.json` w generator-core to wykryje):

```bash
pnpm ecomm generate fixtures/manifests/juice-press.yaml --out D:/projekty/ecomm-shops/lock-refresh
cd D:/projekty/ecomm-shops/lock-refresh && rm pnpm-lock.yaml && pnpm install
cp pnpm-lock.yaml <fabryka>/starters/shop-workspace/pnpm-lock.yaml
```

Uwaga (Windows): generuj sklepy w krótkiej ścieżce (np. `D:/projekty/ecomm-shops/…`). W bardzo długich
ścieżkach (> 260 znaków w `node_modules/.pnpm`) `react-router build` nie znajduje importów pakietu.
