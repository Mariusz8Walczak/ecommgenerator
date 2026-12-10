import { z } from "zod";

/**
 * ecomm.manifest.yaml - schemaVersion 1 (PRD-001, docs/03-intake-data-spec.md).
 *
 * Every field carries wizard metadata (FR-001-02) in its Zod meta:
 *   title      - label (PL)
 *   description- help (PL)
 *   x-level    - required | recommended | optional
 *   x-step     - wizard step (A-L, same letters as the intake spec)
 *   x-list     - set | ordered (arrays only, FR-001-04); `set` lists are sorted + deduped by canonicalize()
 *   x-case     - upper | lower (strings normalized by canonicalize())
 * Choice fields accept "unknown" (FR-001-03). Secrets only as { secretRef } (FR-001-07).
 */

export const SCHEMA_VERSION = 1 as const;
export const UNKNOWN = "unknown" as const;

export type Level = "required" | "recommended" | "optional";
export type Step = "A" | "B" | "C" | "D" | "E" | "F" | "G" | "H" | "I" | "J" | "K" | "L";

export interface FieldMeta {
  title: string;
  description?: string;
  "x-level": Level;
  "x-step": Step;
  "x-list"?: "set" | "ordered";
  "x-case"?: "upper" | "lower";
}

const LEVEL = { W: "required", Z: "recommended", O: "optional" } as const;

function meta(step: Step, label: string, level: keyof typeof LEVEL, help?: string, extra?: Partial<FieldMeta>): FieldMeta {
  const m: FieldMeta = { title: label, "x-level": LEVEL[level], "x-step": step, ...extra };
  if (help) m.description = help;
  return m;
}

/** Field helper: attaches metadata exactly once (Zod .meta() clones the schema). */
function f<T extends z.ZodType>(schema: T, step: Step, label: string, level: keyof typeof LEVEL, help?: string, extra?: Partial<FieldMeta>): T {
  return schema.meta(meta(step, label, level, help, extra) as unknown as Record<string, unknown>) as T;
}

/** Value or the literal "unknown". */
function unk<T extends z.ZodType>(schema: T) {
  return z.union([z.literal(UNKNOWN), schema]);
}

function setOf<T extends z.ZodType>(item: T, step: Step, label: string, level: keyof typeof LEVEL, help?: string) {
  return f(z.array(item), step, label, level, help, { "x-list": "set" });
}

function listOf<T extends z.ZodType>(item: T, step: Step, label: string, level: keyof typeof LEVEL, help?: string) {
  return f(z.array(item), step, label, level, help, { "x-list": "ordered" });
}

const text = z.string().min(1);
const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/i, "Dozwolone tylko a-z, 0-9 i myślnik");
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data w formacie RRRR-MM-DD");
const hexColor = z.string().regex(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i, "Kolor w formacie #rrggbb");
const hostname = z.string().regex(/^(?=.{1,253}$)([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i, "Domena, np. sklep.pl");
const url = z.string().regex(/^https?:\/\/\S+$/i, "Adres URL zaczynający się od http(s)://");
const moduleId = z.string().regex(/^[a-z0-9]+\.[a-z0-9-]+$/, "Id modułu w formacie kategoria.nazwa, np. payment.przelewy24");
const secretName = z.string().regex(/^[A-Z][A-Z0-9_]*$/, "Nazwa sekretu w UPPER_SNAKE_CASE");

export const secretRefSchema = z
  .strictObject({ secretRef: secretName })
  .meta({ title: "Odwołanie do sekretu", description: "Tylko nazwa sekretu; wartość trzymasz w .env / menedżerze sekretów sklepu." });

export const PLATFORM_IDS = ["medusa", "shopify", "shopware", "woocommerce"] as const;
export const TEMPLATE_IDS = ["atelier"] as const;
export const PRODUCT_TYPES = ["configurable", "digital", "made-to-order", "physical", "service", "subscription"] as const;
export const SKU_COUNTS = ["<50", "50-500", "500-5k", "5k-50k", ">50k"] as const;
export const MIGRATE_ITEMS = ["categories", "content", "coupons", "customers", "orders", "products", "redirects", "reviews"] as const;
export const PAGE_TYPES = ["404", "about", "account", "blog", "cart", "category", "checkout", "cms", "contact", "faq", "home", "landing", "product"] as const;
export const PHASES = ["discovery", "setup", "catalog", "checkout", "content", "qa", "launch"] as const;
export const LEGAL_DOC = ["client-provides", "draft-for-lawyer", "ready"] as const;

// A. project ------------------------------------------------------------------
const project = z.strictObject({
  slug: f(slug, "A", "Slug sklepu", "W", "Nazwa repo shop-<slug>; tylko a-z, 0-9 i myślnik.", { "x-case": "lower" }),
  name: f(text, "A", "Nazwa sklepu / marki", "W"),
  client: f(
    z.strictObject({
      legalName: f(unk(text), "A", "Nazwa prawna klienta", "W", "Do regulaminu, stopki i faktur."),
      nip: f(unk(z.string().regex(/^\d{10}$/, "NIP: 10 cyfr bez kresek")), "A", "NIP klienta", "W"),
      address: f(unk(text), "A", "Adres siedziby klienta", "W"),
    }),
    "A",
    "Klient",
    "W",
  ),
  owner: f(unk(text), "A", "Osoba odpowiedzialna po naszej stronie", "W"),
  contact: f(
    z.strictObject({
      email: f(unk(z.email("Adres e-mail")), "A", "E-mail kontaktowy sklepu", "Z", "Widoczny w stopce sklepu.", { "x-case": "lower" }),
      phone: f(unk(z.string().regex(/^[+]?[0-9 ()-]{6,20}$/, "Numer telefonu")), "A", "Telefon kontaktowy sklepu", "O").optional(),
    }),
    "A",
    "Kontakt sklepu",
    "Z",
  ).optional(),
  startDate: f(unk(isoDate), "A", "Data startu projektu", "Z", "Jedna z dwóch dat, jakich używa generator.").optional(),
  targetLaunchDate: f(unk(isoDate), "A", "Planowana data uruchomienia", "Z").optional(),
  budgetTier: f(unk(z.enum(["s", "m", "l", "enterprise"])), "A", "Budżet", "Z", "s / m / l / enterprise — wpływa na rekomendację platformy.").default(UNKNOWN),
  goal: f(text, "A", "Cel sklepu", "W", "1–3 zdania: po co ten sklep."),
  license: f(
    z.strictObject({
      spdx: f(unk(z.enum(["MIT", "proprietary"])), "A", "Licencja kodu sklepu", "O", "MIT dla repozytoriów publicznych, proprietary dla klientów."),
      holder: f(unk(text), "A", "Właściciel praw autorskich", "O"),
      year: f(unk(z.number().int().min(2000).max(2100)), "A", "Rok praw autorskich", "O", "Podawany jawnie — generator nie czyta zegara."),
    }),
    "A",
    "Licencja repozytorium",
    "O",
    "Generator tworzy plik LICENSE (plik użytkownika) tylko gdy wszystkie trzy pola są znane.",
  ).optional(),
});

// B. catalog ------------------------------------------------------------------
const category: z.ZodType<{ name: string; slug?: string | undefined; children?: { name: string; slug?: string | undefined; children?: unknown[] | undefined }[] | undefined }> = z.lazy(() =>
  z.strictObject({
    name: text,
    slug: slug.optional(),
    children: z.array(category).meta({ title: "Podkategorie", "x-level": "optional", "x-step": "B", "x-list": "ordered" }).optional(),
  }),
);

const catalog = z.strictObject({
  niche: f(unk(slug), "B", "Branża (nisza)", "Z", "Id niszy z registry/niches.yaml, np. furniture, juice, fashion. Decyduje o presecie szablonu.", { "x-case": "lower" }).default(UNKNOWN),
  productTypes: setOf(z.enum(PRODUCT_TYPES), "B", "Typy produktów", "W"),
  categories: listOf(category, "B", "Drzewo kategorii", "W", "Maks. 3 poziomy; kolejność = kolejność w menu."),
  skuCount: f(unk(z.enum(SKU_COUNTS)), "B", "Liczba SKU (rząd wielkości)", "W"),
  variants: f(
    z.strictObject({
      enabled: f(unk(z.boolean()), "B", "Czy są warianty", "W"),
      attributes: setOf(text, "B", "Atrybuty wariantów", "W").optional(),
    }),
    "B",
    "Warianty",
    "W",
  ),
  attributes: setOf(text, "B", "Atrybuty filtrowalne", "Z").optional(),
  configurator: f(
    z.strictObject({
      enabled: f(z.boolean(), "B", "Czy produkt się konfiguruje", "O"),
      rules: f(unk(text), "B", "Reguły konfiguratora", "O").optional(),
    }),
    "B",
    "Konfigurator",
    "O",
  ).optional(),
  pricing: f(
    z.strictObject({
      display: f(unk(z.enum(["gross", "net"])), "B", "Ceny brutto czy netto", "W"),
      vatRates: setOf(z.number().int().min(0).max(100), "B", "Stawki VAT", "W"),
      perCustomer: f(unk(z.boolean()), "B", "Ceny indywidualne per klient", "W"),
      b2bPriceLists: f(unk(z.boolean()), "B", "Cenniki B2B per grupa klientów", "W"),
    }),
    "B",
    "Ceny",
    "W",
  ),
  stock: f(
    z.strictObject({
      source: f(unk(z.enum(["erp", "manual", "wholesaler"])), "B", "Źródło stanów magazynowych", "Z"),
      backorders: f(unk(z.boolean()), "B", "Sprzedaż przy braku stanu", "O").optional(),
      madeToOrderLeadTimeDays: f(unk(z.number().int().min(0)), "B", "Czas realizacji na zamówienie (dni)", "O").optional(),
    }),
    "B",
    "Stany magazynowe",
    "Z",
  ).optional(),
  productData: f(
    z.strictObject({
      source: f(unk(z.enum(["csv", "feed-xml", "manual", "shopify-api", "woocommerce-api", "xlsx"])), "B", "Źródło danych produktów", "W"),
      sampleFile: f(unk(text), "B", "Próbka 10–20 produktów", "Z", "Bez próbki mapowanie pól to zgadywanie."),
    }),
    "B",
    "Dane produktów",
    "W",
  ),
  media: f(unk(text), "B", "Zdjęcia produktów", "Z", "Gdzie są zdjęcia, jakość, aranżacje.").optional(),
});

// C. market -------------------------------------------------------------------
const market = z.strictObject({
  segments: setOf(z.enum(["b2b", "b2c"]), "C", "Segmenty klientów", "W"),
  countries: setOf(f(z.string().regex(/^[a-z]{2}$/i, "Kod kraju ISO-3166 (2 litery)"), "C", "Kraj", "W", undefined, { "x-case": "upper" }), "C", "Kraje sprzedaży", "W"),
  languages: setOf(f(z.string().regex(/^[a-z]{2}(-[a-z]{2})?$/i, "Kod języka BCP-47, np. pl"), "C", "Język", "W", undefined, { "x-case": "lower" }), "C", "Języki", "W"),
  currencies: setOf(f(z.string().regex(/^[a-z]{3}$/i, "Kod waluty ISO-4217 (3 litery)"), "C", "Waluta", "W", undefined, { "x-case": "upper" }), "C", "Waluty", "W"),
  personas: listOf(text, "C", "Persony kupujących", "Z").optional(),
  competitors: setOf(url, "C", "Konkurenci / inspiracje", "O").optional(),
});

// D. features -----------------------------------------------------------------
const features = setOf(moduleId, "D", "Moduły sklepu", "W", "Id modułów z registry/modules, np. payment.przelewy24.");

// E. currentSite --------------------------------------------------------------
const currentSite = z.strictObject({
  url: f(unk(url), "E", "Adres obecnego sklepu", "W"),
  platform: f(unk(slug), "E", "Platforma obecnego sklepu", "W", "np. woocommerce", { "x-case": "lower" }),
  theme: f(unk(text), "E", "Motyw obecnego sklepu", "Z").optional(),
  plugins: setOf(text, "E", "Wtyczki obecnego sklepu", "Z").optional(),
  access: f(z.record(z.string().regex(/^[a-zA-Z][a-zA-Z0-9]*$/), secretRefSchema), "E", "Dostępy (tylko secretRef)", "Z").optional(),
  whatWorks: listOf(text, "E", "Co działa w obecnym sklepie", "W"),
  whatHurts: listOf(text, "E", "Co boli w obecnym sklepie", "W"),
  screenshots: listOf(text, "E", "Zrzuty ekranu kluczowych stron", "Z").optional(),
  traffic: f(
    z.strictObject({
      sessionsPerMonth: f(unk(z.number().int().min(0)), "E", "Sesje miesięcznie", "Z").optional(),
      conversionRate: f(unk(z.number().min(0).max(100)), "E", "Konwersja (%)", "Z").optional(),
      aov: f(unk(z.number().min(0)), "E", "Średnia wartość koszyka", "Z").optional(),
      topUrls: listOf(text, "E", "Top URL-e z ruchu (do przekierowań)", "Z").optional(),
    }),
    "E",
    "Ruch",
    "Z",
  ).optional(),
  migrate: setOf(z.enum(MIGRATE_ITEMS), "E", "Co migrujemy", "W"),
});

// F. brand --------------------------------------------------------------------
const brand = z.strictObject({
  logo: f(unk(text), "F", "Logo", "W", "SVG albo PNG ≥ 1000 px."),
  colors: f(
    z.strictObject({
      primary: f(unk(f(hexColor, "F", "Kolor", "W", undefined, { "x-case": "lower" })), "F", "Kolor główny", "W"),
      secondary: f(unk(f(hexColor, "F", "Kolor", "W", undefined, { "x-case": "lower" })), "F", "Kolor dodatkowy", "W").optional(),
      accent: f(unk(f(hexColor, "F", "Kolor", "W", undefined, { "x-case": "lower" })), "F", "Kolor akcentu", "W").optional(),
    }),
    "F",
    "Kolory marki",
    "W",
  ),
  fonts: f(
    z.strictObject({
      heading: f(unk(text), "F", "Font nagłówków", "Z").optional(),
      body: f(unk(text), "F", "Font tekstu", "Z").optional(),
    }),
    "F",
    "Fonty",
    "Z",
  ).optional(),
  tone: setOf(text, "F", "Charakter marki (przymiotniki)", "Z").optional(),
  tagline: f(text, "F", "Hasło marki", "O", "Krótki opis sklepu w stopce i w meta description.").optional(),
  announcement: f(text, "F", "Pasek ogłoszeń", "O", "Tekst paska nad nagłówkiem, np. darmowa dostawa od 200 zł.").optional(),
  references: listOf(text, "F", "Sklepy-inspiracje", "O").optional(),
});

// G. template -----------------------------------------------------------------
const decidedBy = z.string().regex(/^(user|recommender@\d+\.\d+\.\d+)$/, "user albo recommender@x.y.z");

const template = z.strictObject({
  choice: f(z.enum(["auto", ...TEMPLATE_IDS]), "G", "Szablon", "W", "auto = rekomender wybiera z rejestru.").default("auto"),
  preset: f(z.union([z.literal("auto"), slug]), "G", "Preset szablonu", "Z", "Id presetu (np. press-juice) albo auto.", { "x-case": "lower" }).default("auto"),
  decidedBy: f(decidedBy, "G", "Kto zdecydował o szablonie", "O").optional(),
  rationale: setOf(text, "G", "Reguły uzasadniające wybór szablonu", "O").optional(),
  headerVariant: f(slug, "G", "Wariant nagłówka", "O").optional(),
  productCardVariant: f(slug, "G", "Wariant karty produktu", "O").optional(),
  pages: setOf(z.enum(PAGE_TYPES), "G", "Typy stron w v1", "Z").default(["cart", "category", "checkout", "home", "product"]),
});

// H. legal --------------------------------------------------------------------
const legal = z.strictObject({
  terms: f(unk(z.enum(LEGAL_DOC)), "H", "Regulamin", "W"),
  privacyPolicy: f(unk(z.enum(LEGAL_DOC)), "H", "Polityka prywatności", "W"),
  returns: f(unk(z.enum(LEGAL_DOC)), "H", "Polityka zwrotów", "W"),
  omnibus: f(unk(z.boolean()), "H", "Omnibus (najniższa cena z 30 dni)", "W"),
  consentMode: f(unk(z.boolean()), "H", "Baner cookies + Consent Mode v2", "W"),
  cmp: f(unk(z.enum(["cookiebot", "cookieyes", "custom"])), "H", "Narzędzie zgód (CMP)", "O").optional(),
  accessibility: f(unk(z.enum(["exempt-micro", "required"])), "H", "Wymóg EAA (dostępność)", "Z", "required albo exempt-micro (mikroprzedsiębiorstwo).").default(UNKNOWN),
  ageRestricted: f(unk(z.boolean()), "H", "Produkty z ograniczeniem wieku", "O").optional(),
  regulatedProducts: setOf(slug, "H", "Produkty regulowane", "O", "np. alcohol, tobacco, cbd, supplements, medical-devices").optional(),
});

// I. integrations -------------------------------------------------------------
const syncSystem = unk(
  z.strictObject({
    system: text,
    direction: setOf(z.enum(["customers", "orders", "prices", "products", "stock"]), "I", "Co synchronizujemy", "Z"),
    frequency: unk(text),
  }),
);
const idOrSecret = unk(z.union([text, secretRefSchema]));

const integrations = z.strictObject({
  erp: f(syncSystem, "I", "ERP", "Z").optional(),
  wms: f(syncSystem, "I", "WMS", "Z").optional(),
  pim: f(syncSystem, "I", "PIM", "Z").optional(),
  analytics: f(
    z.strictObject({
      ga4: f(idOrSecret, "I", "GA4 (id pomiaru)", "W").optional(),
      gtm: f(idOrSecret, "I", "Google Tag Manager (id kontenera)", "W").optional(),
      metaPixel: f(idOrSecret, "I", "Meta Pixel", "O").optional(),
      googleAds: f(idOrSecret, "I", "Google Ads", "O").optional(),
    }),
    "I",
    "Analityka",
    "W",
  ),
  email: f(
    unk(
      z.strictObject({
        transactional: f(unk(text), "I", "Dostawca maili transakcyjnych", "Z"),
        sender: f(unk(text), "I", "Nadawca maili", "Z"),
        domain: f(unk(hostname), "I", "Domena nadawcy", "Z"),
      }),
    ),
    "I",
    "E-mail transakcyjny",
    "Z",
  ),
  crm: f(unk(text), "I", "CRM", "O").optional(),
});

// J. infra --------------------------------------------------------------------
const infra = z.strictObject({
  domain: f(unk(f(hostname, "J", "Domena", "W", undefined, { "x-case": "lower" })), "J", "Domena produkcyjna", "W"),
  dnsManagedBy: f(unk(text), "J", "Kto zarządza DNS", "Z").optional(),
  hosting: f(unk(text), "J", "Hosting", "Z").optional(),
  deploy: f(unk(z.enum(["docker-caddy", "none"])), "J", "Wdrożenie na własny serwer", "Z", "docker-caddy = Dockerfile + docker compose z Caddy (automatyczny HTTPS); pliki użytkownika, tworzone raz.").optional(),
  environments: setOf(z.enum(["local", "production", "staging"]), "J", "Środowiska", "Z").default(["local", "production", "staging"]),
  accounts: f(z.record(z.string().regex(/^[a-zA-Z][a-zA-Z0-9]*$/), unk(text)), "J", "Konta (bez haseł)", "O").optional(),
  secrets: setOf(secretName, "J", "Nazwy sekretów", "O", "Nigdy wartości — tylko nazwy.").optional(),
});

// K. platform -----------------------------------------------------------------
const platform = z.strictObject({
  choice: f(z.enum(["auto", ...PLATFORM_IDS]), "K", "Platforma", "W", "auto = rekomender wybiera.").default("auto"),
  constraints: setOf(slug, "K", "Ograniczenia wyboru platformy", "Z", "np. stay-on-wordpress, open-source-required, saas-preferred").default([]),
  decidedBy: f(decidedBy, "K", "Kto zdecydował o platformie", "O").optional(),
  rationale: setOf(text, "K", "Reguły uzasadniające wybór platformy", "O").optional(),
});

// L. delivery -----------------------------------------------------------------
const delivery = z.strictObject({
  docsLanguage: f(z.enum(["pl"]), "L", "Język dokumentacji sklepu", "O").default("pl"),
  taskManager: f(z.strictObject({ projectSlug: f(slug, "L", "Slug projektu w task-managerze", "Z", undefined, { "x-case": "lower" }) }), "L", "Task-manager", "Z").optional(),
  team: listOf(text, "L", "Zespół", "O").optional(),
  phases: listOf(z.enum(PHASES), "L", "Fazy projektu", "O").default([...PHASES]),
});

export const manifestSchema = z
  .strictObject({
    schemaVersion: z.literal(SCHEMA_VERSION),
    project,
    catalog,
    market,
    features: features.default([]),
    currentSite: f(currentSite, "E", "Obecna strona", "W", "Pomiń sekcję, jeśli sklep nie istnieje.").optional(),
    brand,
    template: template.default({ choice: "auto", preset: "auto", pages: ["cart", "category", "checkout", "home", "product"] }),
    legal,
    integrations,
    infra,
    platform: platform.default({ choice: "auto", constraints: [] }),
    delivery: delivery.default({ docsLanguage: "pl", phases: [...PHASES] }),
  })
  .meta({ title: "ecomm.manifest.yaml", description: "Wkład sklepu dla Ecommgenerator (schemaVersion 1)." });

export type Manifest = z.output<typeof manifestSchema>;
export type ManifestInput = z.input<typeof manifestSchema>;
export type PlatformId = (typeof PLATFORM_IDS)[number];
