---
name: ecomm-template-registry
description: Add, update or evaluate React storefront templates and presets in registry/templates (platform-independent, ADR-006) - niches, page types, required capabilities, reference WoodMart demos, brand-token defaults. Use when adding a preset, mapping a WoodMart demo to a preset, or when the template recommendation looks wrong.
---

# Rejestr szablonów i presetów

Szablony to nasz kod React (`templates/<id>/`), niezależny od platformy. Rejestr opisuje je danymi, żeby rekomender mógł wybrać preset. Kod komponentów → skill `ecomm-storefront-templates`.

## Plik szablonu
```yaml
# registry/templates/atelier.yaml
id: atelier
name: Atelier
version: "0.1.0"
pageTypes: [home, category, product, cart, checkout, account, blog, cms, faq, contact, 404]
presets:
  - id: furniture
    niches: [furniture, home-decor, handmade, wood]          # słownik: registry/niches.yaml
    requiredCapabilities: []                                  # np. [wishlist] jeśli preset bez tego nie ma sensu
    optionalCapabilities: [wishlist, compare, reviews]
    referenceDemos: [<demo WoodMart z docs/reference/woodmart-demos.md>]
    headerVariant: centered-logo
    productCardVariant: hover-swap
    tokens: { primary: "#...", fontHeading: "...", fontBody: "..." }   # domyślne; brand z manifestu nadpisuje
    home: presets/furniture/home.json                        # kompozycja sekcji
```

## Zasady
- **Nazwy własne.** Presety nazywamy po branży/charakterze, nigdy nazwą WoodMart ani nazwą jego dema. `referenceDemos` to tylko odnośnik do materiału referencyjnego.
- **Bez zasobów WoodMart** (kod, CSS, grafiki, zdjęcia, teksty) — ADR-006. Obrazy w presetach: własne placeholdery lub licencja wolna, z zapisem źródła.
- `niches` tylko ze słownika; nowa nisza = wpis w `registry/niches.yaml`.
- `requiredCapabilities` decyduje, na których platformach preset jest dostępny — wpisuj ostrożnie (lepiej `optional` + ukrywanie w UI).
- Każdy preset musi działać z samymi tokenami marki klienta (kolory, fonty, logo) i przechodzić kontrast WCAG AA (walidacja przy generowaniu).
- Ocena presetu („czy pasuje do klienta”): branża, typy stron, potrzebne capabilities, charakter marki (`brand.tone`) — w tabeli, z odwołaniem do reguł.
- Po zmianie: `pnpm registry:check` + `ecomm-determinism-check`.
