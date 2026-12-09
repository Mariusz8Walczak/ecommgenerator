import type { ProductUsp } from "../context/StorefrontContext.js";
import type { HeaderVariant } from "../components/Header.js";
import type { ProductCardVariant } from "../components/ProductCard.js";
import type { Messages } from "../i18n/index.js";
import type { HomeSectionConfig } from "../sections/types.js";

/** A preset = default tokens (tokens.css) + home composition + component variants + industry copy. No component forks. */
export interface PresetDefinition {
  id: string;
  template: "atelier";
  family: string;
  label: string;
  /** Industries this preset is recommended for (feeds registry/templates for the recommender). */
  industries: string[];
  headerVariant: HeaderVariant;
  productCardVariant: ProductCardVariant;
  listingCardVariant: ProductCardVariant;
  home: HomeSectionConfig[];
  headerLinks: { label: string; href: string }[];
  productUsps: ProductUsp[];
  /** Industry-specific UI copy overriding template defaults. */
  messages: Partial<Messages>;
  /** UX references only (ADR-006). Nothing from these demos is copied. */
  referenceDemos: string[];
}
