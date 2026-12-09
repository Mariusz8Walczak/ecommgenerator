---
name: ecomm-module-authoring
description: Add or change a shop feature module in registry/modules (payments, shipping, invoicing, marketing, B2B, legal like Omnibus or consent) with per-platform implementations and the doc fragments that feed the brief, PRD, task plan and launch checklist. Use when a client needs a feature the registry lacks, or a plugin/app/package version changes.
---

# Moduły rejestru

Moduł to jednocześnie dane (co zainstalować na której platformie) i treść (co napisać w dokumentach sklepu). Jakość dokumentów generowanych = jakość tych fragmentów (ADR-003).

## Struktura
```
registry/modules/payment.przelewy24/
├─ module.yaml
└─ docs/
   ├─ brief.md       1–3 zdania dla klienta: co daje, ile kosztuje (prowizje), co musi założyć
   ├─ prd.md         wymagania REQ (bez id — id nadaje docs-gen), kryteria akceptacji
   ├─ tasks.yaml     zadania do taskplanu (EN!), z zależnościami po kluczach
   └─ checklist.md   punkty launch checklist (test płatności, zwrot, mail)
```

```yaml
# module.yaml
id: payment.przelewy24
category: payment            # payment|shipping|invoicing|marketplace|marketing|catalog|account|content|legal|integration|i18n
label: Przelewy24 (z BLIK)
requires: []                 # inne moduły
conflicts: []
config:
  - { key: P24_MERCHANT_ID, secret: false }
  - { key: P24_CRC_KEY, secret: true }
implementations:
  woocommerce: { kind: plugin, source: wpackagist, slug: <slug-wtyczki>, version: "<przypięta>" }
  shopify:     { kind: app, name: "<nazwa aplikacji>", installable: manual }
  medusa:      { kind: package, name: "<pakiet>", version: "<przypięta>", maturity: scaffold }
  shopware:    null           # brak → rekomender wykluczy Shopware, jeśli moduł wymagany
storefront:                   # jeśli moduł wpływa na front (checkout headless)
  component: PaymentRedirect  # komponent z szablonu albo null
  checkoutStep: payment
```

## Zasady
- **Wersje przypięte** i zweryfikowane (sprawdź aktualną wersję w źródle — wpackagist/npm/App Store — zanim wpiszesz). Nie wpisuj wersji z pamięci.
- `maturity: stable | community | scaffold` — `scaffold` generuje ryzyko w briefie.
- `tasks.yaml` po angielsku (task-manager), klucze stabilne: `issue.payment.przelewy24.sandbox`.
- Teksty `brief.md` piszesz dla właściciela sklepu, bez żargonu. `prd.md` — dla wykonawcy, testowalnie.
- Po zmianie: walidacja rejestru (`pnpm registry:check`) + `ecomm-determinism-check` (bump `registryVersion`).
