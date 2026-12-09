/**
 * Metafield contract between the Shopify backend (starters/shopify provisioning creates these as metafield
 * definitions) and ShopifyCommerceClient (reads them through the Storefront API).
 *
 * Every definition MUST be created with Storefront access `PUBLIC_READ` (Admin API:
 * `metafieldDefinitionCreate(definition: { ..., access: { storefront: PUBLIC_READ } })`), otherwise the
 * Storefront API returns `null` for it. Amounts are integers in minor units (grosze, cents).
 */
export interface ShopifyMetafieldDefinition {
  ownerType: "PRODUCT" | "PRODUCTVARIANT";
  namespace: string;
  key: string;
  /** Shopify metafield type (Admin API `type`). */
  type: string;
  name: string;
  description: string;
  /** false = Shopify standard definition (enable it, do not create it). */
  custom: boolean;
}

export const SHOPIFY_METAFIELD_NAMESPACE = "ecomm";

export const SHOPIFY_METAFIELDS = {
  /**
   * Omnibus (EU): lowest price in the 30 days before the current promotion, per currency, in minor units:
   * `{"EUR": 12900}` or `{"PLN": 259000, "EUR": 59900}` (Shopify Markets: one value per market currency).
   * A bare integer is accepted too and read in the variant's price currency (single-currency shops).
   * Shown only when the variant has compareAtPrice in that currency.
   */
  lowestPrice30d: {
    ownerType: "PRODUCTVARIANT", namespace: "ecomm", key: "lowest_price_30d", type: "json", custom: true,
    name: "Najniższa cena z 30 dni", description: "Omnibus: najniższa cena z 30 dni przed obniżką, w jednostkach drobnych per waluta, np. {\"EUR\":12900}.",
  },
  /** Returnable container deposit per unit, grosze. Display only: Shopify checkout does not charge it (README "Luki"). */
  deposit: {
    ownerType: "PRODUCTVARIANT", namespace: "ecomm", key: "deposit", type: "number_integer", custom: true,
    name: "Kaucja (gr)", description: "Kaucja za opakowanie zwrotne za sztukę, w groszach.",
  },
  leadTimeDays: {
    ownerType: "PRODUCTVARIANT", namespace: "ecomm", key: "lead_time_days", type: "number_integer", custom: true,
    name: "Czas realizacji (dni)", description: "Produkt na zamówienie: dni do wysyłki.",
  },
  summary: {
    ownerType: "PRODUCT", namespace: "ecomm", key: "summary", type: "multi_line_text_field", custom: true,
    name: "Krótki opis", description: "Lead pod nazwą produktu (gdy brak: początek opisu).",
  },
  subtitle: {
    ownerType: "PRODUCT", namespace: "ecomm", key: "subtitle", type: "single_line_text_field", custom: true,
    name: "Podtytuł na karcie", description: "Krótka linia pod nazwą na listingu, np. marka albo gramatura.",
  },
  badges: {
    ownerType: "PRODUCT", namespace: "ecomm", key: "badges", type: "list.single_line_text_field", custom: true,
    name: "Etykiety", description: "new | bestseller | made-to-order | seasonal | chilled (sale liczy się sama z compareAtPrice).",
  },
  specs: {
    ownerType: "PRODUCT", namespace: "ecomm", key: "specs", type: "json", custom: true,
    name: "Specyfikacja", description: "JSON: [{\"label\":\"Wymiary\",\"value\":\"120 × 80 cm\"}].",
  },
  foodInfo: {
    ownerType: "PRODUCT", namespace: "ecomm", key: "food_info", type: "json", custom: true,
    name: "Informacja o żywności", description: "JSON w kształcie FoodInfo (storefront-kit): skład, alergeny, wartości odżywcze (UE 1169/2011).",
  },
  related: {
    ownerType: "PRODUCT", namespace: "ecomm", key: "related", type: "list.product_reference", custom: true,
    name: "Powiązane produkty", description: "Produkty pokazywane w sekcji „Może Ci się spodobać”.",
  },
  /**
   * PRD-013: products bought together with this one, written ONLY by the co-purchase job
   * (backend scripts/compute-also-bought.ts): aggregates, top K by lift, no order or customer data.
   * Source of "Customers also bought" / "Frequently bought together" (ADR-011).
   */
  alsoBought: {
    ownerType: "PRODUCT", namespace: "ecomm", key: "also_bought", type: "list.product_reference", custom: true,
    name: "Kupowane razem (job)", description: "Zapisuje job compute-also-bought (agregaty par z zamówień). Nie edytuj ręcznie: etykieta „Customers also bought” wymaga danych z zamówień.",
  },
  /** PRD-013: manual pairing ("Pairs well with" / "Complete the set"); wins over Shopify COMPLEMENTARY when set. */
  pairsWith: {
    ownerType: "PRODUCT", namespace: "ecomm", key: "pairs_with", type: "list.product_reference", custom: true,
    name: "Pasuje do (ręcznie)", description: "Ręcznie dobrane produkty komplementarne: sekcja „Pairs well with” / „Complete the set”.",
  },
  /**
   * PRD-013 FR-013-07: attributes read by the compatibility rules (config/compatibility.json), JSON object, e.g.
   * device `{"chargerIncluded":false,"minW":20,"usbPd":true}`, charger `{"type":"charger","connector":"usb-c","maxW":65,"usbPd":true}`.
   */
  compatibility: {
    ownerType: "PRODUCT", namespace: "ecomm", key: "compatibility", type: "json", custom: true,
    name: "Kompatybilność", description: "JSON z atrybutami dla reguł kompatybilności (np. moc ładowarki, USB PD, ładowarka w zestawie).",
  },
  /**
   * Market-specific legal product data (PRD-014): JSON in the shape of ProductCompliance (storefront-kit) -
   * manufacturer/GPSR, FCC, Prop 65, warranty, energy labels, charger, battery, jewelry and food delivery data.
   * Required keys per market come from registry/compliance (checked by `ecomm compliance-check` and the import gate).
   */
  compliance: {
    ownerType: "PRODUCT", namespace: "ecomm", key: "compliance", type: "json", custom: true,
    name: "Zgodność z przepisami", description: "JSON w kształcie ProductCompliance (storefront-kit): producent (GPSR), FCC, Prop 65, gwarancja, etykiety energetyczne, ładowarka, bateria, biżuteria (FTC), żywność.",
  },
  rating: {
    ownerType: "PRODUCT", namespace: "reviews", key: "rating", type: "rating", custom: false,
    name: "Ocena (standard Shopify)", description: "Standardowa definicja; zapisują ją aplikacje opinii.",
  },
  ratingCount: {
    ownerType: "PRODUCT", namespace: "reviews", key: "rating_count", type: "number_integer", custom: false,
    name: "Liczba ocen (standard Shopify)", description: "Standardowa definicja; zapisują ją aplikacje opinii.",
  },
} as const satisfies Record<string, ShopifyMetafieldDefinition>;

export type ShopifyMetafieldName = keyof typeof SHOPIFY_METAFIELDS;

function identifiers(owner: ShopifyMetafieldDefinition["ownerType"]): string {
  return Object.values(SHOPIFY_METAFIELDS as Record<string, ShopifyMetafieldDefinition>)
    .filter((m) => m.ownerType === owner)
    .map((m) => `{namespace: "${m.namespace}", key: "${m.key}"}`)
    .join(", ");
}

/** GraphQL literal for `metafields(identifiers: [...])` (constant, so queries stay static strings). */
export const PRODUCT_METAFIELD_IDS = `[${identifiers("PRODUCT")}]`;
export const VARIANT_METAFIELD_IDS = `[${identifiers("PRODUCTVARIANT")}]`;
