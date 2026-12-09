import type { PresetDefinition } from "../types.js";
import type { HomeSectionConfig } from "../../sections/types.js";
import home from "./home.json" with { type: "json" };

export const lumenEditorial: PresetDefinition = {
  id: "lumen-editorial",
  template: "atelier",
  family: "lumen",
  label: "Lumen Editorial — biżuteria, zegarki, dobra premium",
  industries: ["jewellery", "watches", "engagement-rings", "luxury-accessories", "silversmith"],
  headerVariant: "logo-center",
  productCardVariant: "classic",
  listingCardVariant: "classic",
  home: home as HomeSectionConfig[],
  headerLinks: [
    { label: "Pierścionki zaręczynowe", href: "/kategoria/pierscionki" },
    { label: "Grawer", href: "/strona/o-nas" },
  ],
  productUsps: [
    { icon: "shield", text: "Certyfikat próby i 24 miesiące gwarancji" },
    { icon: "truck", text: "Wysyłka ubezpieczona, pudełko prezentowe" },
    { icon: "return", text: "30 dni na zwrot (bez graweru)" },
  ],
  messages: {
    "product.specs": "Szczegóły wyrobu",
    "product.shippingBody": "Wysyłamy ubezpieczonym kurierem w pudełku prezentowym. Biżuteria z grawerem jest wykonywana na zamówienie i nie podlega zwrotowi.",
    "product.leadTime": "Wykonujemy na zamówienie: wysyłka za {days} dni roboczych",
    "newsletter.body": "Nowe kolekcje, porady o pielęgnacji i zaproszenia do pracowni.",
  },
  referenceDemos: ["woodmart:jewellery", "wokiee:jewelry", "wokiee:watches"],
};
