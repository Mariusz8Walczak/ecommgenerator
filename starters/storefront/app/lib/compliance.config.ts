import type { MarketCompliance } from "@ecomm/storefront-kit";
import { shopConfig } from "./shop.config";

/**
 * Compliance profile of each market (PRD-014). In a generated shop this file is GENERATED from registry/compliance
 * for the shop's countries and niche only. In the factory starter it holds every profile with the rules of all
 * categories, so each demo preset previews its sections; a factory test keeps it equal to the registry.
 */
export const complianceProfiles: Record<string, MarketCompliance> = {
  "eu": {
    "profile": "eu",
    "label": "Unia Europejska",
    "priceDisplay": "gross",
    "rules": [
      {
        "id": "eu.eprivacy.consent",
        "scope": "shop",
        "component": "ConsentBanner",
        "severity": "block",
        "legalRef": "eu.eprivacy"
      },
      {
        "id": "eu.odr-removed.no-link",
        "scope": "shop",
        "component": "FooterLegalLinks",
        "severity": "block",
        "legalRef": "eu.odr-removed"
      },
      {
        "id": "eu.omnibus.lowest-price",
        "scope": "shop",
        "component": "OmnibusPrice",
        "severity": "block",
        "legalRef": "eu.omnibus"
      },
      {
        "id": "eu.battery.info",
        "scope": "product",
        "component": "BatteryInfo",
        "severity": "warn",
        "legalRef": "eu.battery"
      },
      {
        "id": "eu.ce.declaration",
        "scope": "product",
        "component": "CeDeclaration",
        "severity": "block",
        "legalRef": "eu.ce"
      },
      {
        "id": "eu.common-charger.pictogram",
        "scope": "product",
        "component": "ChargerPictogram",
        "severity": "warn",
        "legalRef": "eu.common-charger"
      },
      {
        "id": "eu.energy-label.eprel",
        "scope": "product",
        "component": "EnergyLabelEU",
        "severity": "warn",
        "legalRef": "eu.energy-label"
      },
      {
        "id": "eu.energy-label.label",
        "scope": "product",
        "component": "EnergyLabelEU",
        "severity": "block",
        "legalRef": "eu.energy-label"
      },
      {
        "id": "eu.gpsr.manufacturer",
        "scope": "product",
        "component": "ManufacturerInfo",
        "severity": "block",
        "legalRef": "eu.gpsr"
      },
      {
        "id": "eu.gpsr.responsible-person",
        "scope": "product",
        "component": "ManufacturerInfo",
        "severity": "block",
        "legalRef": "eu.gpsr"
      },
      {
        "id": "eu.gpsr.safety-warnings",
        "scope": "product",
        "component": "SafetyWarnings",
        "severity": "block",
        "legalRef": "eu.gpsr"
      },
      {
        "id": "eu.weee.take-back",
        "scope": "product",
        "component": "WeeeNotice",
        "severity": "warn",
        "legalRef": "eu.weee"
      },
      {
        "id": "eu.food-info.mandatory",
        "scope": "product",
        "component": "FoodInformation",
        "severity": "block",
        "legalRef": "eu.food-info"
      },
      {
        "id": "eu.food-info.nutrition",
        "scope": "product",
        "component": "FoodInformation",
        "severity": "warn",
        "legalRef": "eu.food-info"
      }
    ]
  },
  "us": {
    "profile": "us",
    "label": "USA",
    "priceDisplay": "net-plus-tax",
    "rules": [
      {
        "id": "us.mail-order.shipping-time",
        "scope": "shop",
        "component": "ShippingInfo",
        "severity": "warn",
        "legalRef": "us.mail-order"
      },
      {
        "id": "us.price.all-in",
        "scope": "shop",
        "component": "PriceTaxNote",
        "severity": "block",
        "legalRef": "us.ca-sb478"
      },
      {
        "id": "us.price.net-plus-tax",
        "scope": "shop",
        "component": "PriceTaxNote",
        "severity": "block",
        "legalRef": "us.sales-tax"
      },
      {
        "id": "us.privacy.choices-link",
        "scope": "shop",
        "component": "PrivacyChoicesLink",
        "severity": "block",
        "legalRef": "us.ccpa"
      },
      {
        "id": "us.privacy.gpc",
        "scope": "shop",
        "component": "GpcSignal",
        "severity": "block",
        "legalRef": "us.ccpa"
      },
      {
        "id": "us.energyguide.label",
        "scope": "product",
        "component": "EnergyGuideUS",
        "severity": "block",
        "legalRef": "us.energyguide"
      },
      {
        "id": "us.fcc.authorization",
        "scope": "product",
        "component": "FccInfo",
        "severity": "block",
        "legalRef": "us.fcc"
      },
      {
        "id": "us.lithium-shipping.battery",
        "scope": "product",
        "component": "BatteryInfo",
        "severity": "warn",
        "legalRef": "us.lithium-shipping"
      },
      {
        "id": "us.magnuson-moss.warranty",
        "scope": "product",
        "component": "WarrantyLink",
        "severity": "block",
        "legalRef": "us.magnuson-moss"
      },
      {
        "id": "us.prop65.assessment",
        "scope": "product",
        "component": "Prop65Warning",
        "severity": "block",
        "legalRef": "us.prop65"
      },
      {
        "id": "us.prop65.warning",
        "scope": "product",
        "component": "Prop65Warning",
        "severity": "block",
        "legalRef": "us.prop65"
      },
      {
        "id": "us.ftc-jewelry.metal",
        "scope": "product",
        "component": "JewelryDisclosure",
        "severity": "block",
        "legalRef": "us.ftc-jewelry"
      },
      {
        "id": "us.ftc-jewelry.stones",
        "scope": "product",
        "component": "JewelryDisclosure",
        "severity": "block",
        "legalRef": "us.ftc-jewelry"
      },
      {
        "id": "us.food-allergens.ingredients",
        "scope": "product",
        "component": "FoodInformation",
        "severity": "warn",
        "legalRef": "us.food-allergens"
      },
      {
        "id": "us.food-allergens.major",
        "scope": "product",
        "component": "AllergenStatement",
        "severity": "block",
        "legalRef": "us.food-allergens"
      },
      {
        "id": "us.food-allergens.nutrition",
        "scope": "product",
        "component": "FoodInformation",
        "severity": "warn",
        "legalRef": "us.food-allergens"
      },
      {
        "id": "us.mail-order.perishable",
        "scope": "product",
        "component": "PerishableNotice",
        "severity": "warn",
        "legalRef": "us.mail-order"
      }
    ]
  }
};

/** Selling country -> profile id. */
export const complianceCountries: Record<string, string> = {
  "AT": "eu",
  "BE": "eu",
  "BG": "eu",
  "CY": "eu",
  "CZ": "eu",
  "DE": "eu",
  "DK": "eu",
  "EE": "eu",
  "ES": "eu",
  "FI": "eu",
  "FR": "eu",
  "GR": "eu",
  "HR": "eu",
  "HU": "eu",
  "IE": "eu",
  "IT": "eu",
  "LT": "eu",
  "LU": "eu",
  "LV": "eu",
  "MT": "eu",
  "NL": "eu",
  "PL": "eu",
  "PT": "eu",
  "RO": "eu",
  "SE": "eu",
  "SI": "eu",
  "SK": "eu",
  "US": "us"
};

/** Profile of a market country, undefined when the factory has no profile for it. */
export function complianceFor(country: string): MarketCompliance | undefined {
  const id = complianceCountries[country.toUpperCase()];
  return id ? complianceProfiles[id] : undefined;
}

/** Profile of the preview shop's market: region of shop.config locale ("en-US" -> US, "pl-PL" -> PL). */
export const activeCompliance: MarketCompliance | undefined = complianceFor(shopConfig.locale.split("-")[1] ?? "PL");
