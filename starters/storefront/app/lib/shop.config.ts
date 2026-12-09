import type { MockCatalogId } from "@ecomm/storefront-kit/mock";

/**
 * Shop configuration. In a generated shop repo this file is GENERATED from ecomm.manifest.yaml
 * (project.name, market, template.preset, brand) and has exactly one constant config.
 *
 * In the factory starter it holds the demo shops, one per implemented preset, so presets can be
 * previewed: STOREFRONT_PRESET=press-juice pnpm storefront:dev. This env switch exists only in the
 * factory starter, never in generated shops (determinism contract, docs/02-determinism.md).
 */
interface ShopConfig {
  name: string;
  tagline: string;
  announcement: string;
  contactEmail: string;
  contactPhone: string;
  locale: string;
  currency: string;
  preset: string;
  /** Dev/demo only: which mock catalogue backs the shop. Generated shops use a platform client. */
  mockCatalog: MockCatalogId;
  /** Canonical origin for JSON-LD and canonical URLs - from manifest infra.domain, never from the request. */
  origin: string;
}

const demoShops: Record<string, ShopConfig> = {
  "hearth-classic": {
    name: "Przykład Meble",
    tagline: "Fikcyjna pracownia meblowa — sklep demonstracyjny fabryki Ecommgenerator.",
    announcement: "Darmowa dostawa dodatków od 500 zł · Kod WITAJ10 na pierwsze zamówienie",
    contactEmail: "kontakt@example.com",
    contactPhone: "+48 000 000 000",
    locale: "pl-PL",
    currency: "PLN",
    preset: "hearth-classic",
    mockCatalog: "furniture",
    origin: "https://example.com",
  },
  "press-juice": {
    name: "Przykład Tłocznia",
    tagline: "Fikcyjna tłocznia soków — sklep demonstracyjny fabryki Ecommgenerator.",
    announcement: "Darmowa dostawa chłodnicza od 150 zł · Kod WITAJ10 na pierwsze zamówienie",
    contactEmail: "kontakt@example.com",
    contactPhone: "+48 000 000 000",
    locale: "pl-PL",
    currency: "PLN",
    preset: "press-juice",
    mockCatalog: "juice",
    origin: "https://example.com",
  },
  "thread-campaign": {
    name: "Przykład Odzież",
    tagline: "Fikcyjna marka odzieżowa — sklep demonstracyjny fabryki Ecommgenerator.",
    announcement: "Darmowa dostawa od 300 zł · 30 dni na zwrot",
    contactEmail: "kontakt@example.com",
    contactPhone: "+48 000 000 000",
    locale: "pl-PL",
    currency: "PLN",
    preset: "thread-campaign",
    mockCatalog: "fashion",
    origin: "https://example.com",
  },
  "lumen-editorial": {
    name: "Przykład Pracownia Złotnicza",
    tagline: "Fikcyjna pracownia złotnicza — sklep demonstracyjny fabryki Ecommgenerator.",
    announcement: "Grawer bez dopłaty · Wysyłka ubezpieczona od 200 zł gratis",
    contactEmail: "kontakt@example.com",
    contactPhone: "+48 000 000 000",
    locale: "pl-PL",
    currency: "PLN",
    preset: "lumen-editorial",
    mockCatalog: "jewellery",
    origin: "https://example.com",
  },
  "circuit-spec": {
    name: "Przykład Elektronika",
    tagline: "Fikcyjny sklep z elektroniką — sklep demonstracyjny fabryki Ecommgenerator.",
    announcement: "Wysyłka w 24 h · Darmowa dostawa od 99 zł",
    contactEmail: "kontakt@example.com",
    contactPhone: "+48 000 000 000",
    locale: "pl-PL",
    currency: "PLN",
    preset: "circuit-spec",
    mockCatalog: "electronics",
    origin: "https://example.com",
  },
  "harvest-fresh": {
    name: "Przykład Gospodarstwo",
    tagline: "Fikcyjny sklep z żywnością od rolników — sklep demonstracyjny fabryki Ecommgenerator.",
    announcement: "Zamów do 20:00 — dowieziemy jutro · Darmowy dowóz od 200 zł",
    contactEmail: "kontakt@example.com",
    contactPhone: "+48 000 000 000",
    locale: "pl-PL",
    currency: "PLN",
    preset: "harvest-fresh",
    mockCatalog: "grocery",
    origin: "https://example.com",
  },
  "press-soda": {
    name: "Przykład Lemoniadownia",
    tagline: "Fikcyjna lemoniadownia (napoje bezalkoholowe) — sklep demonstracyjny fabryki Ecommgenerator.",
    announcement: "Szkło zwrotne · Darmowa dostawa od 150 zł",
    contactEmail: "kontakt@example.com",
    contactPhone: "+48 000 000 000",
    locale: "pl-PL",
    currency: "PLN",
    preset: "press-soda",
    mockCatalog: "soda",
    origin: "https://example.com",
  },
  "remedy-herbal": {
    name: "Przykład Zielarnia",
    tagline: "Fikcyjna zielarnia — sklep demonstracyjny fabryki Ecommgenerator.",
    announcement: "Darmowa dostawa od 120 zł · Partia i pochodzenie na każdej torebce",
    contactEmail: "kontakt@example.com",
    contactPhone: "+48 000 000 000",
    locale: "pl-PL",
    currency: "PLN",
    preset: "remedy-herbal",
    mockCatalog: "herbal",
    origin: "https://example.com",
  },
  // US showcase shops (PRD-012): en-US, USD, English paths and the English mock catalogues.
  // STOREFRONT_PRESET=circuit-spec-us pnpm storefront:dev
  "circuit-spec-us": {
    name: "Voltaic Supply",
    tagline: "Audio and remote-work gear for people who read spec sheets. A fictional demo store.",
    announcement: "Ships within 24 hours · Free shipping over $50",
    contactEmail: "hello@example.com",
    contactPhone: "+1 555 010 0000",
    locale: "en-US",
    currency: "USD",
    preset: "circuit-spec",
    mockCatalog: "electronics",
    origin: "https://example.com",
  },
  "lumen-editorial-us": {
    name: "Maison Aurel",
    tagline: "Fine jewelry and watches. A fictional demo store.",
    announcement: "Free engraving · Free insured shipping",
    contactEmail: "hello@example.com",
    contactPhone: "+1 555 010 0000",
    locale: "en-US",
    currency: "USD",
    preset: "lumen-editorial",
    mockCatalog: "jewellery",
    origin: "https://example.com",
  },
  "harvest-fresh-us": {
    name: "Greenfold Market",
    tagline: "Local produce and pantry, delivered in 2-hour windows. A fictional demo store.",
    announcement: "Order by 8 p.m. for delivery tomorrow · Free delivery over $75",
    contactEmail: "hello@example.com",
    contactPhone: "+1 555 010 0000",
    locale: "en-US",
    currency: "USD",
    preset: "harvest-fresh",
    mockCatalog: "grocery",
    origin: "https://example.com",
  },
};

// Replaced at build time by Vite `define` (vite.config.ts) - a constant in both server and client bundles.
const selected: string = process.env.STOREFRONT_PRESET || "hearth-classic";

export const shopConfig: ShopConfig = demoShops[selected] ?? demoShops["hearth-classic"]!;
