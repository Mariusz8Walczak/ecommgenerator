import type { PresetDefinition } from "../types.js";
import type { HomeSectionConfig } from "../../sections/types.js";
import home from "./home.json" with { type: "json" };

export const circuitSpec: PresetDefinition = {
  id: "circuit-spec",
  template: "atelier",
  family: "circuit",
  label: "Circuit Spec — elektronika, AGD, sprzęt z parametrami",
  industries: ["electronics", "consumer-electronics", "computers", "phones", "audio", "home-appliances"],
  headerVariant: "category-bar",
  productCardVariant: "classic",
  listingCardVariant: "classic",
  home: home as HomeSectionConfig[],
  headerLinks: [
    { label: "Promocje", href: "/szukaj?sort=price-asc" },
    { label: "Serwis i gwarancja", href: "/strona/dostawa-i-zwroty" },
  ],
  productUsps: [
    { icon: "truck", text: "Wysyłka w 24 h, darmowa od 99 zł" },
    { icon: "shield", text: "Gwarancja producenta 24 miesiące" },
    { icon: "return", text: "30 dni na zwrot, odbiór zużytego sprzętu gratis" },
  ],
  messages: {
    "product.specs": "Specyfikacja",
    "product.shippingBody": "Zamówienia złożone do 14:00 wysyłamy tego samego dnia. Przy dostawie nowego urządzenia bezpłatnie odbierzemy zużyty sprzęt tego samego rodzaju.",
    "newsletter.body": "Promocje tygodnia i testy sprzętu. Raz w tygodniu, bez spamu.",
  },
  referenceDemos: ["woodmart:electronics", "woodmart:mega-electronics", "wokiee:electronics", "wokiee:hardware"],
};
