import type { PresetDefinition } from "../types.js";
import type { HomeSectionConfig } from "../../sections/types.js";
import home from "./home.json" with { type: "json" };

export const harvestFresh: PresetDefinition = {
  id: "harvest-fresh",
  template: "atelier",
  family: "harvest",
  label: "Harvest Fresh — żywność świeża, warzywa, piekarnie, delikatesy",
  industries: ["grocery", "fresh-produce", "farm-shop", "bakery", "delicatessen", "organic-food"],
  headerVariant: "logo-left",
  productCardVariant: "compact",
  listingCardVariant: "compact",
  home: home as HomeSectionConfig[],
  headerLinks: [
    { label: "Skrzynki", href: "/kategoria/skrzynki" },
    { label: "Strefy dowozu", href: "/strona/dostawa-i-zwroty" },
  ],
  productUsps: [
    { icon: "truck", text: "Dowóz w 2-godzinnym oknie, minimalne zamówienie 60 zł" },
    { icon: "leaf", text: "Z pola na stół w 24 godziny" },
    { icon: "shield", text: "Świeżość gwarantowana albo zwrot pieniędzy" },
  ],
  messages: {
    "product.specs": "Informacje o produkcie",
    "product.shippingBody": "Dowozimy własnym transportem w wybranym 2-godzinnym oknie lub do odbioru w sklepie przy gospodarstwie. Żywność łatwo psująca się nie podlega zwrotowi, ale jeśli coś nie było świeże — oddamy pieniądze.",
    "newsletter.body": "Co tydzień lista tego, co jest w sezonie, i przepis na niedzielny obiad.",
  },
  referenceDemos: ["woodmart:grocery", "woodmart:organic", "wokiee:organic", "wokiee:bakery"],
};
