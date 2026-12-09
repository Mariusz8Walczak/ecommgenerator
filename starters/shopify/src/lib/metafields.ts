/**
 * Metafield definitions created by provision. Mirror of SHOPIFY_METAFIELDS in @ecomm/commerce-client-shopify
 * (the storefront contract: namespace "ecomm", Storefront access PUBLIC_READ, amounts in minor units) plus the
 * backend-only Omnibus history. A factory test keeps this list in sync with the client package.
 * Standard Shopify definitions (reviews.rating, reviews.rating_count) are filled by review apps, not created here.
 */
export const ECOMM_NAMESPACE = "ecomm";

export interface MetafieldDefinitionSpec {
  ownerType: "PRODUCT" | "PRODUCTVARIANT";
  key: string;
  type: string;
  name: string;
  description: string;
  storefront: "PUBLIC_READ" | "NONE";
}

export const METAFIELD_DEFINITIONS: readonly MetafieldDefinitionSpec[] = [
  {
    ownerType: "PRODUCTVARIANT",
    key: "lowest_price_30d",
    type: "json",
    name: "Najniższa cena z 30 dni",
    description: "Omnibus: najniższa cena z 30 dni przed obniżką, w jednostkach drobnych per waluta, np. {\"PLN\":229000}. Liczy ją job price-history.",
    storefront: "PUBLIC_READ",
  },
  { ownerType: "PRODUCTVARIANT", key: "deposit", type: "number_integer", name: "Kaucja (gr)", description: "Kaucja za opakowanie zwrotne za sztukę, w groszach.", storefront: "PUBLIC_READ" },
  { ownerType: "PRODUCTVARIANT", key: "lead_time_days", type: "number_integer", name: "Czas realizacji (dni)", description: "Produkt na zamówienie: dni do wysyłki.", storefront: "PUBLIC_READ" },
  { ownerType: "PRODUCT", key: "summary", type: "multi_line_text_field", name: "Krótki opis", description: "Lead pod nazwą produktu (gdy brak: początek opisu).", storefront: "PUBLIC_READ" },
  { ownerType: "PRODUCT", key: "subtitle", type: "single_line_text_field", name: "Podtytuł na karcie", description: "Krótka linia pod nazwą na listingu, np. marka albo gramatura.", storefront: "PUBLIC_READ" },
  { ownerType: "PRODUCT", key: "badges", type: "list.single_line_text_field", name: "Etykiety", description: "new | bestseller | made-to-order | seasonal | chilled (sale liczy się sama z compareAtPrice).", storefront: "PUBLIC_READ" },
  { ownerType: "PRODUCT", key: "specs", type: "json", name: "Specyfikacja", description: "JSON: [{\"label\":\"Wymiary\",\"value\":\"120 × 80 cm\"}].", storefront: "PUBLIC_READ" },
  { ownerType: "PRODUCT", key: "food_info", type: "json", name: "Informacja o żywności", description: "JSON w kształcie FoodInfo (storefront-kit): skład, alergeny, wartości odżywcze.", storefront: "PUBLIC_READ" },
  { ownerType: "PRODUCT", key: "related", type: "list.product_reference", name: "Powiązane produkty", description: "Produkty pokazywane w sekcji „Może Ci się spodobać”.", storefront: "PUBLIC_READ" },
  { ownerType: "PRODUCT", key: "also_bought", type: "list.product_reference", name: "Kupowane razem (job)", description: "Zapisuje job compute-also-bought (agregaty par z zamówień). Nie edytuj ręcznie.", storefront: "PUBLIC_READ" },
  { ownerType: "PRODUCT", key: "pairs_with", type: "list.product_reference", name: "Pasuje do (ręcznie)", description: "Ręcznie dobrane produkty komplementarne: sekcja „Pairs well with” / „Complete the set”.", storefront: "PUBLIC_READ" },
  { ownerType: "PRODUCT", key: "compatibility", type: "json", name: "Kompatybilność", description: "JSON z atrybutami dla reguł kompatybilności (config/compatibility.json).", storefront: "PUBLIC_READ" },
  {
    ownerType: "PRODUCTVARIANT",
    key: "price_history",
    type: "json",
    name: "Historia cen (Omnibus)",
    description: "Historia cen wariantu zapisywana przez job price-history (tylko backend).",
    storefront: "NONE",
  },
];
