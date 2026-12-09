import type { ShopContext } from "../context.js";
import { compareStrings } from "../fsutil.js";
import { primaryMarket } from "../storefront.js";

/**
 * WooCommerce backend adapter (PRD-006). Pure: plan entries + renderers, bytes derive from the manifest,
 * the registry and starters/woocommerce only.
 */
export const WOO_STARTER = "starters/woocommerce";

/** Copied verbatim from the starter (generated: verify checks them). */
export const WOO_COPIED = [
  ".env.example",
  ".gitignore",
  "data/README.md",
  "docker-compose.yml",
  "importer/import.php",
  "importer/lib.php",
  "importer/product-mapping.example.json",
  "importer/sample-products.csv",
  "mu-plugins/ecomm-headless.php",
  "scripts/apply-store-config.php",
  "scripts/import-products.sh",
  "scripts/provision.sh",
  "scripts/seed-demo.php",
  "scripts/seed-demo.sh",
] as const;

/** Copied once from the starter, then owned by the shop team (re-generation never overwrites). */
export const WOO_USER_COPIED: ReadonlyArray<{ from: string; to: string }> = [
  { from: "importer/product-mapping.example.json", to: "config/product-mapping.json" },
];

/** Starter files copied only when the shop has the module (mu-plugins written by the factory, not wordpress.org). */
export const WOO_MODULE_FILES: Readonly<Record<string, readonly string[]>> = {
  "payment.payu": ["mu-plugins/ecomm-payu.php"],
  "payment.przelewy24": ["mu-plugins/ecomm-p24.php"],
  "shipping.inpost": ["mu-plugins/ecomm-inpost.php"],
};

export function wooModuleFiles(ctx: ShopContext): string[] {
  const files = ctx.modules.flatMap((m) => WOO_MODULE_FILES[m.id] ?? []);
  return [...new Set(files)].sort(compareStrings);
}

/** WooCommerce core pinned by the adapter (verified on wordpress.org 2026-12-08). */
export const WOO_CORE = { slug: "woocommerce", version: "11.3.1" } as const;

export interface WooPluginEntry {
  slug: string;
  version: string;
  module: string;
}

export interface WooPendingPlugin {
  module: string;
  package: string;
  note: string;
}

/** Modules with a verified wordpress.org slug + version are installed; the rest are listed as manual steps. */
export function wooPlugins(ctx: ShopContext): { install: WooPluginEntry[]; manual: WooPendingPlugin[] } {
  const install: WooPluginEntry[] = [{ slug: WOO_CORE.slug, version: WOO_CORE.version, module: "core" }];
  const manual: WooPendingPlugin[] = [];
  for (const mod of [...ctx.modules].sort((a, b) => compareStrings(a.id, b.id))) {
    const impl = mod.implementations.woocommerce;
    if (impl.support !== "plugin") continue;
    if (impl.slug && impl.version) install.push({ slug: impl.slug, version: impl.version, module: mod.id });
    else manual.push({ module: mod.id, package: impl.package ?? mod.label, note: impl.note ?? "" });
  }
  return { install, manual };
}

/** PL VAT classes. Standard rate always present; reduced rates only when the catalogue uses them. */
const VAT_CLASSES: Record<number, { class: string; name: string }> = {
  23: { class: "", name: "VAT 23%" },
  8: { class: "reduced-rate", name: "VAT 8%" },
  5: { class: "vat-5", name: "VAT 5%" },
  0: { class: "zero-rate", name: "VAT 0%" },
};

export function wooStoreConfig(ctx: ShopContext): Record<string, unknown> {
  const m = ctx.manifest;
  const { currency } = primaryMarket(m);
  const countries = [...m.market.countries].map((c) => c.toUpperCase()).sort(compareStrings);
  const base = countries.includes("PL") ? "PL" : (countries[0] ?? "PL");
  const vat = new Set<number>([23, ...((m.catalog.pricing?.vatRates ?? []) as number[])]);
  const taxRates = [...vat]
    .filter((r) => VAT_CLASSES[r] !== undefined)
    .sort((a, b) => b - a)
    .map((r) => ({ country: base, rate: `${r.toFixed(4)}`, name: VAT_CLASSES[r]!.name, class: VAT_CLASSES[r]!.class }));
  const payments: string[] = [];
  if (ctx.modules.some((x) => x.id === "payment.bank-transfer")) payments.push("bacs");
  if (ctx.modules.some((x) => x.id === "payment.przelewy24")) payments.push("ecomm_p24");
  if (ctx.modules.some((x) => x.id === "payment.payu")) payments.push("ecomm_payu");
  return {
    currency,
    baseCountry: base,
    sellingCountries: countries,
    pricesIncludeTax: m.catalog.pricing?.display !== "net",
    taxRates,
    pages: [
      { slug: "regulamin", title: "Regulamin" },
      { slug: "polityka-prywatnosci", title: "Polityka prywatności" },
    ],
    payments,
  };
}

/** Seed for config/shipping.json (owner: user) - costs are a business decision, not in the manifest. */
export function wooShippingSeed(ctx: ShopContext): Record<string, unknown> {
  const has = (id: string) => ctx.modules.some((x) => x.id === id);
  const methods: Record<string, string>[] = [{ type: "flat_rate", title: "Kurier", cost: "19.99" }];
  if (has("shipping.inpost")) methods.push({ type: "flat_rate", title: "Paczkomat InPost", cost: "14.99", pickupPoint: "inpost" });
  if (has("shipping.pickup")) methods.push({ type: "local_pickup", title: "Odbiór osobisty", cost: "0" });
  return {
    _comment: "Plik zespołu sklepu (owner: user): strefy, metody i koszty wysyłki. Generator go nie nadpisuje. Metoda z \"pickupPoint\": \"inpost\" wymaga wyboru paczkomatu w checkoucie (mu-plugin ecomm-inpost.php). Metody dopasowujemy po typie i tytule - zmiana tytułu doda nową metodę.",
    shippingZones: [{ name: "Polska", countries: ["PL"], methods }],
  };
}

export function wooReadme(ctx: ShopContext): string {
  const { manual } = wooPlugins(ctx);
  const lines = [
    `# Backend WooCommerce — ${ctx.manifest.project.name}`,
    "",
    "WordPress + WooCommerce w Dockerze jako panel i API. Klient widzi storefront React (`../storefront`).",
    "",
    "## Start",
    "",
    "```bash",
    "cp .env.example .env            # uzupełnij hasła (tylko lokalnie, nigdy do repo)",
    "docker compose up -d",
    "MSYS_NO_PATHCONV=1 docker compose run --rm wpcli /ecomm/scripts/provision.sh   # idempotentny",
    "MSYS_NO_PATHCONV=1 docker compose run --rm wpcli /ecomm/scripts/seed-demo.sh   # opcjonalnie: dane demo",
    "```",
    "",
    "`MSYS_NO_PATHCONV=1` jest potrzebne tylko w Git Bash na Windows.",
    "",
    "## Pliki",
    "",
    "| Plik | Właściciel | Opis |",
    "|---|---|---|",
    "| `config/store.json` | generator | waluta, kraje, VAT, strony prawne, płatności natywne — z manifestu |",
    "| `config/plugins.json` | generator | wtyczki z przypiętymi wersjami — z modułów |",
    "| `config/shipping.json` | zespół sklepu | strefy, metody i koszty wysyłki |",
    "| `mu-plugins/ecomm-headless.php` | generator | Omnibus (najniższa cena 30 dni), kaucja, CORS — w Store API jako `extensions.ecomm` |",
    "| `config/product-mapping.json` | zespół sklepu | mapowanie kolumn CSV klienta na pola produktu |",
    "| `importer/` | generator | import produktów (CSV albo obecny sklep WooCommerce), idempotentny po SKU |",
    "| `data/` | — | pliki klienta do importu; poza repo (`.gitignore`) |",
  ];
  const hasP24 = ctx.modules.some((x) => x.id === "payment.przelewy24");
  if (hasP24) lines.push("| `mu-plugins/ecomm-p24.php` | generator | bramka Przelewy24 (REST API v1): rejestracja transakcji, przekierowanie, opłacenie zamówienia tylko po zweryfikowanym powiadomieniu |");
  const hasPayu = ctx.modules.some((x) => x.id === "payment.payu");
  if (hasPayu) lines.push("| `mu-plugins/ecomm-payu.php` | generator | bramka PayU (REST API 2.1): utworzenie płatności, przekierowanie, opłacenie zamówienia tylko po podpisanym powiadomieniu COMPLETED |");
  const hasInpost = ctx.modules.some((x) => x.id === "shipping.inpost");
  if (hasInpost) lines.push("| `mu-plugins/ecomm-inpost.php` | generator | paczkomaty InPost: wyszukiwarka punktów dla storefrontu, wymagany wybór w checkoucie, paczkomat zapisany w zamówieniu |");
  lines.push("");
  if (hasInpost) {
    lines.push(
      "## Paczkomaty InPost",
      "",
      "Metoda „Paczkomat InPost” z `config/shipping.json` (`\"pickupPoint\": \"inpost\"`) wymaga wyboru paczkomatu. Storefront szuka punktów przez `GET /wp-json/ecomm/v1/pickup-points?method=<rate>&q=<miasto|kod|KOD_PACZKOMATU>` — backend pyta API punktów InPost i trzyma wyniki godzinę w cache.",
      "",
      "- Zamówienie dostaje paczkomat w polach `_ecomm_pickup_point` i `_ecomm_pickup_point_address`, w adresie dostawy (firma = „Paczkomat KOD”), w notatce, w panelu zamówienia i w mailach.",
      "- Checkout bez paczkomatu albo z nieistniejącym kodem jest odrzucany; gdy API InPost nie odpowiada, poprawnie zbudowany kod przechodzi z notatką „zweryfikuj przed nadaniem”.",
      "- `INPOST_API_TOKEN` (token API Points z Managera Paczek) jest opcjonalny — wysyłamy go tylko, gdy jest ustawiony.",
      "- Etykiety: wtyczka „InPost for WooCommerce” (instalowana przez provisioning) czyta paczkomat z `_parcel_machine_id` / `_parcel_machine_desc`, które zapisuje mu-plugin. Provisioning włącza jej panel nadawania dla wszystkich zamówień (`easypack_enable_metabox_for_all_orders`), bo nasza metoda paczkomatowa to `flat_rate`. Token ShipX i dane nadawcy ustawiasz w ustawieniach wtyczki.",
      "- Metody samej wtyczki (`easypack_parcel_machines*`), jeśli dodasz je w strefie wysyłki, też wymagają wyboru paczkomatu w storefroncie.",
      "",
    );
  }
  if (hasP24) {
    lines.push(
      "## Przelewy24",
      "",
      "Bramka `ecomm_p24` jest widoczna w checkoucie dopiero, gdy w `.env` są `P24_MERCHANT_ID`, `P24_API_KEY` i `P24_CRC_KEY` (opcjonalnie `P24_POS_ID`; `P24_SANDBOX=1` to sandbox, `0` produkcja). Wartości tylko w `.env` / menedżerze sekretów.",
      "",
      "- Adres powiadomień (urlStatus): `<WP_URL>/wp-json/ecomm/v1/p24/status` — musi być osiągalny z internetu (produkcja i sandbox).",
      "- Powrót klienta (urlReturn): `<STOREFRONT_ORIGIN>/dziekujemy/<id zamówienia>`.",
      "- Zamówienie zmienia status na opłacone wyłącznie po powiadomieniu z poprawnym podpisem i udanym `transaction/verify`; odrzucone powiadomienia trafiają do notatek zamówienia.",
      "",
    );
  }
  if (hasPayu) {
    lines.push(
      "## PayU",
      "",
      "Bramka `ecomm_payu` jest widoczna w checkoucie dopiero, gdy w `.env` są `PAYU_POS_ID`, `PAYU_CLIENT_SECRET` i `PAYU_MD5_KEY` (drugi klucz; `PAYU_CLIENT_ID` domyślnie = POS ID; `PAYU_SANDBOX=1` to sandbox `secure.snd.payu.com`, `0` produkcja). Wartości tylko w `.env` / menedżerze sekretów.",
      "",
      "- Adres powiadomień (notifyUrl): `<WP_URL>/wp-json/ecomm/v1/payu/notify` — musi być osiągalny z internetu (produkcja i sandbox).",
      "- Powrót klienta (continueUrl): `<STOREFRONT_ORIGIN>/dziekujemy/<id zamówienia>`.",
      "- Zamówienie zmienia status na opłacone wyłącznie po powiadomieniu `COMPLETED` z poprawnym podpisem `OpenPayu-Signature` (drugi klucz) i zgodną kwotą/walutą; `CANCELED` oznacza nieopłacone zamówienie jako nieudane. Odrzucone powiadomienia trafiają do notatek zamówienia.",
      "- W punkcie płatności PayU zostaw włączony automatyczny odbiór płatności — inaczej płatność czeka w statusie `WAITING_FOR_CONFIRMATION`.",
      "",
    );
  }
  const source = ctx.manifest.catalog.productData?.source;
  const fromWoo = ctx.manifest.currentSite?.platform === "woocommerce";
  lines.push(
    "## Import produktów",
    "",
    `Źródło w manifeście: \`${typeof source === "string" ? source : "nieznane"}\`. Import jest idempotentny po SKU: ponowne uruchomienie aktualizuje zmienione produkty i nie tworzy duplikatów. Slugi ze źródła są zachowane, atrybuty trafiają do globalnych taksonomii (filtry w storefroncie), zdjęcia są pobierane raz na adres.`,
    "",
    "```bash",
    "# CSV: dopasuj config/product-mapping.json do pliku klienta, plik połóż w data/",
    "MSYS_NO_PATHCONV=1 docker compose run --rm wpcli /ecomm/scripts/import-products.sh csv /ecomm/data/produkty.csv --dry-run",
    "MSYS_NO_PATHCONV=1 docker compose run --rm wpcli /ecomm/scripts/import-products.sh csv /ecomm/data/produkty.csv",
    "```",
    "",
    "Przykład formatu: `importer/sample-products.csv` (warianty = wiersze z `SKU rodzica`).",
    "",
  );
  if (fromWoo) {
    lines.push(
      "Z obecnego sklepu WooCommerce (REST API v3, klucz **tylko do odczytu** w `.env`: `CURRENT_WC_KEY`, `CURRENT_WC_SECRET`):",
      "",
      "```bash",
      "MSYS_NO_PATHCONV=1 docker compose run --rm wpcli /ecomm/scripts/import-products.sh woo https://adres-obecnego-sklepu --dry-run",
      "```",
      "",
    );
  }
  if (manual.length) {
    lines.push("## Wtyczki do instalacji ręcznej", "", "Nie ma ich na wordpress.org albo wersja nie jest jeszcze przypięta w rejestrze fabryki:", "");
    for (const p of manual) lines.push(`- **${p.package}** (moduł \`${p.module}\`)${p.note ? ` — ${p.note}` : ""}`);
    lines.push("");
  }
  return lines.join("\n");
}
