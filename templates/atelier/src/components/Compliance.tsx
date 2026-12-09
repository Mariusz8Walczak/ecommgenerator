import { useEffect, useState, type ReactNode } from "react";
import type { ComplianceParty, MarketCompliance, Product, ProductCompliance } from "@ecomm/storefront-kit";
import { overridable, useStorefront } from "../context/StorefrontContext.js";
import { complianceTranslator, type ComplianceMessageKey } from "./compliance-messages.js";
import styles from "./Compliance.module.css";

/**
 * Market-aware compliance sections (PRD-014, ADR-010). What is shown comes from the active market's profile
 * (generated from registry/compliance into the shop), what is said comes from the product's legal data
 * (Shopify metafield ecomm.compliance / ecomm.food_info). No `if (country === "US")` here: a component renders
 * when its rule is active on the market and the product has the data. Every visual element has a text alternative.
 */

type Tc = ReturnType<typeof complianceTranslator>;

/**
 * Where each registry component (COMPLIANCE_COMPONENTS in @ecomm/registry) is implemented. "section" = inside
 * <ComplianceSection>, "price" = <MarketPriceNote>, "footer" = <PrivacyChoicesLink>, "template" = elsewhere in the
 * template (Price/Omnibus, ConsentBanner, ProductTabs, Footer), "planned" = not implemented yet (matrix shows a gap).
 */
export const COMPLIANCE_COMPONENTS = {
  AllergenStatement: "section",
  BatteryInfo: "section",
  CeDeclaration: "section",
  ChargerPictogram: "section",
  ConsentBanner: "template",
  EnergyGuideUS: "section",
  EnergyLabelEU: "section",
  FccInfo: "section",
  FoodInformation: "template",
  FooterLegalLinks: "template",
  GpcSignal: "footer",
  JewelryDisclosure: "section",
  ManufacturerInfo: "section",
  OmnibusPrice: "template",
  PerishableNotice: "section",
  PriceTaxNote: "price",
  PrivacyChoicesLink: "footer",
  Prop65Warning: "section",
  ReviewsPolicy: "planned",
  SafetyWarnings: "section",
  ShippingInfo: "template",
  WarrantyLink: "section",
  WeeeNotice: "section",
  WithdrawalFunction: "planned",
} as const satisfies Record<string, "section" | "price" | "footer" | "template" | "planned">;

export type ComplianceComponentName = keyof typeof COMPLIANCE_COMPONENTS;

/** Components of the active market (deduplicated, in profile rule order). */
export function activeComponents(market: MarketCompliance | undefined): string[] {
  if (!market) return [];
  return [...new Set(market.rules.map((r) => r.component))];
}

function useCompliance(): { market: MarketCompliance | undefined; tc: Tc; active: Set<string> } {
  const { compliance, locale } = useStorefront();
  return { market: compliance, tc: complianceTranslator(locale), active: new Set(activeComponents(compliance)) };
}

// ---------------------------------------------------------------------------
// product page section
// ---------------------------------------------------------------------------

function Block({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <div className={styles.block} data-compliance={id}>
      <h3 className={styles.blockTitle}>{title}</h3>
      {children}
    </div>
  );
}

function Party({ party }: { party: ComplianceParty }) {
  return (
    <address className={styles.party}>
      <strong>{party.name}</strong>
      <br />
      {party.postalAddress}
      <br />
      <a href={`mailto:${party.email}`}>{party.email}</a>
      {party.url ? (
        <>
          <br />
          <a href={party.url} rel="noopener">{party.url.replace(/^https?:\/\//, "")}</a>
        </>
      ) : null}
    </address>
  );
}

export function ManufacturerInfo({ data, tc }: { data: ProductCompliance; tc: Tc }) {
  if (!data.manufacturer) return null;
  return (
    <Block id="ManufacturerInfo" title={tc("manufacturer.title")}>
      <Party party={data.manufacturer} />
      {data.euResponsiblePerson ? (
        <>
          <p className={styles.sub}>{tc("manufacturer.responsible")}</p>
          <Party party={data.euResponsiblePerson} />
        </>
      ) : null}
    </Block>
  );
}

export function SafetyWarnings({ data, tc }: { data: ProductCompliance; tc: Tc }) {
  if (!data.safetyWarnings?.length) return null;
  return (
    <Block id="SafetyWarnings" title={tc("safety.title")}>
      <ul className={styles.list}>{data.safetyWarnings.map((w) => <li key={w}>{w}</li>)}</ul>
    </Block>
  );
}

export function CeDeclaration({ data, tc }: { data: ProductCompliance; tc: Tc }) {
  if (!data.ceDeclarationUrl) return null;
  return (
    <Block id="CeDeclaration" title={tc("ce.title")}>
      <p>
        <span className={styles.ce} aria-hidden="true">CE</span> {tc("ce.body")} <a href={data.ceDeclarationUrl} rel="noopener">{tc("ce.link")}</a>
      </p>
    </Block>
  );
}

const ENERGY_CLASSES = ["A", "B", "C", "D", "E", "F", "G"];

/** Coloured class arrow of the EU energy label (shown next to the price and in the section). */
export function EnergyClassArrow({ energy, tc }: { energy: NonNullable<ProductCompliance["energyLabelEu"]>; tc: Tc }) {
  const idx = Math.max(0, ENERGY_CLASSES.indexOf(energy.class.toUpperCase()));
  const label = `${tc("energy.class", { class: energy.class })}${energy.scale ? ` ${tc("energy.scale", { scale: energy.scale })}` : ""}`;
  return (
    <a href={energy.labelUrl} className={styles.energyArrow} data-class={ENERGY_CLASSES[idx]} rel="noopener" aria-label={`${label} — ${tc("energy.label")}`}>
      <span aria-hidden="true">{energy.class}</span>
    </a>
  );
}

export function EnergyLabelEU({ data, tc }: { data: ProductCompliance; tc: Tc }) {
  const e = data.energyLabelEu;
  if (!e) return null;
  return (
    <Block id="EnergyLabelEU" title={tc("energy.title")}>
      <p className={styles.row}>
        <EnergyClassArrow energy={e} tc={tc} /> {tc("energy.class", { class: e.class })}{e.scale ? ` ${tc("energy.scale", { scale: e.scale })}` : ""}
      </p>
      <ul className={styles.links}>
        <li><a href={e.labelUrl} rel="noopener">{tc("energy.label")}</a></li>
        <li><a href={e.sheetUrl} rel="noopener">{tc("energy.sheet")}</a></li>
      </ul>
      {e.eprelId ? <p className={styles.muted}>{tc("energy.eprel", { id: e.eprelId })}</p> : null}
    </Block>
  );
}

export function EnergyGuideUS({ data, tc }: { data: ProductCompliance; tc: Tc }) {
  if (!data.energyGuideUs) return null;
  return (
    <Block id="EnergyGuideUS" title={tc("energyGuide.title")}>
      <p><a href={data.energyGuideUs} rel="noopener">{tc("energyGuide.link")}</a></p>
    </Block>
  );
}

/** Common-charger pictogram (RED 2022/2380): charger in the box or not, plus the power label. Text alternative included. */
export function ChargerPictogram({ data, tc }: { data: ProductCompliance; tc: Tc }) {
  const c = data.charger;
  if (!c) return null;
  const status = c.included ? tc("charger.included") : tc("charger.notIncluded");
  return (
    <Block id="ChargerPictogram" title={tc("charger.title")}>
      <div className={styles.row}>
        <svg className={styles.pictogram} viewBox="0 0 48 48" width="48" height="48" role="img" aria-label={status}>
          <rect x="4" y="4" width="40" height="40" rx="3" fill="none" stroke="currentColor" strokeWidth="2" />
          <rect x="16" y="18" width="16" height="18" rx="2" fill="none" stroke="currentColor" strokeWidth="2" />
          <path d="M20 18v-6M28 18v-6" stroke="currentColor" strokeWidth="2" />
          {c.included ? null : <path d="M8 40L40 8" stroke="currentColor" strokeWidth="3" />}
        </svg>
        <div className={styles.chargerLabel} aria-label={`${tc("charger.power", { min: c.minW, max: c.maxW })}${c.usbPd ? `, ${tc("charger.pd")}` : ""}`}>
          <span aria-hidden="true">{c.minW}–{c.maxW}W</span>
          {c.usbPd ? <span aria-hidden="true">USB PD</span> : null}
        </div>
        <p>
          {status}. {tc("charger.power", { min: c.minW, max: c.maxW })}
          {c.usbPd ? `. ${tc("charger.pd")}` : ""}.
        </p>
      </div>
    </Block>
  );
}

export function FccInfo({ data, tc }: { data: ProductCompliance; tc: Tc }) {
  if (!data.fcc) return null;
  return (
    <Block id="FccInfo" title={tc("fcc.title")}>
      <p>{data.fcc.type === "id" ? tc("fcc.id", { value: data.fcc.value }) : tc("fcc.sdoc", { value: data.fcc.value })}</p>
    </Block>
  );
}

/** Prop 65 warning before purchase (27 CCR 25602): shown only when the product's assessment requires it. */
export function Prop65Warning({ data, tc }: { data: ProductCompliance; tc: Tc }) {
  const p = data.prop65;
  if (!p?.required) return null;
  const text = p.warningText || tc("prop65.default", { chemicals: (p.chemicals ?? []).join(", ") });
  return (
    <Block id="Prop65Warning" title={tc("prop65.title")}>
      <p className={styles.warning} role="note">
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" className={styles.triangle}>
          <path d="M12 2L1 22h22L12 2z" fill="currentColor" />
          <path d="M12 9v6M12 17.5v1.5" stroke="var(--color-bg)" strokeWidth="2" />
        </svg>
        <strong>{tc("prop65.warning")}</strong> {text}
      </p>
    </Block>
  );
}

export function WarrantyLink({ data, tc }: { data: ProductCompliance; tc: Tc }) {
  if (!data.warrantyUrl) return null;
  return (
    <Block id="WarrantyLink" title={tc("warranty.title")}>
      {data.warrantySummary ? <p>{data.warrantySummary}</p> : null}
      <p><a href={data.warrantyUrl} rel="noopener">{tc("warranty.link")}</a></p>
    </Block>
  );
}

export function BatteryInfo({ data, tc, profile }: { data: ProductCompliance; tc: Tc; profile: string }) {
  const b = data.battery;
  if (!b) return null;
  return (
    <Block id="BatteryInfo" title={tc("battery.title")}>
      <p>{tc("battery.body", { chemistry: b.chemistry, wh: b.wh, removable: b.removable ? tc("battery.removable") : tc("battery.builtIn") })}</p>
      <p className={styles.muted}>{profile === "us" ? tc("battery.us") : tc("battery.eu")}</p>
    </Block>
  );
}

export function WeeeNotice({ data, tc }: { data: ProductCompliance; tc: Tc }) {
  if (!data.weee) return null;
  return (
    <Block id="WeeeNotice" title={tc("weee.title")}>
      <p className={styles.row}>
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" className={styles.icon}>
          <path d="M7 6h10l-1 14H8L7 6zM5 6h14M10 4h4" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path d="M4 3l16 18" stroke="currentColor" strokeWidth="1.5" />
        </svg>
        {tc("weee.body")}
      </p>
    </Block>
  );
}

/** FTC Jewelry Guides (16 CFR 23): metal fineness, stone origin and treatment, in words. */
export function JewelryDisclosure({ data, tc }: { data: ProductCompliance; tc: Tc }) {
  const j = data.jewelry;
  if (!j) return null;
  return (
    <Block id="JewelryDisclosure" title={tc("jewelry.title")}>
      <dl className={styles.facts}>
        <div><dt>{tc("jewelry.metal")}</dt><dd>{j.fineness} {j.metal}</dd></div>
        {j.plating ? <div><dt>{tc("jewelry.plating")}</dt><dd>{j.plating}</dd></div> : null}
        <div>
          <dt>{tc("jewelry.stones")}</dt>
          <dd>
            {j.stones.length === 0 ? tc("jewelry.noStones") : (
              <ul className={styles.list}>
                {j.stones.map((s) => (
                  <li key={`${s.type}-${s.origin}`}>{tc("jewelry.stone", { type: s.type, origin: tc(`jewelry.origin.${s.origin}` as ComplianceMessageKey), treatment: s.treatment })}</li>
                ))}
              </ul>
            )}
          </dd>
        </div>
      </dl>
    </Block>
  );
}

/** "Contains:" statement of major allergens (FALCPA + FASTER Act) - text, not colour. */
export function AllergenStatement({ product, tc }: { product: Product; tc: Tc }) {
  const f = product.foodInfo;
  if (!f) return null;
  return (
    <Block id="AllergenStatement" title={tc("allergens.title")}>
      <p><strong>{f.allergens.length ? tc("allergens.contains", { list: f.allergens.join(", ") }) : tc("allergens.none")}</strong></p>
    </Block>
  );
}

export function PerishableNotice({ data, tc }: { data: ProductCompliance; tc: Tc }) {
  const f = data.food;
  if (!f) return null;
  return (
    <Block id="PerishableNotice" title={tc("perishable.title")}>
      {f.perishable ? <p>{tc("perishable.body")}</p> : null}
      <p>{tc("perishable.storage", { storage: f.storage })}</p>
      {f.deliveryNote ? <p className={styles.muted}>{f.deliveryNote}</p> : null}
    </Block>
  );
}

/**
 * All product compliance blocks the active market requires, in the market's rule order. Renders nothing when the
 * shop has no compliance profile or the product has no data for any active rule.
 */
function ComplianceSectionImpl({ product }: { product: Product }) {
  const { market, tc, active } = useCompliance();
  if (!market) return null;
  const data: ProductCompliance = product.compliance ?? {};
  const blocks: ReactNode[] = [];
  for (const name of activeComponents(market)) {
    if (!active.has(name)) continue;
    const props = { data, tc };
    switch (name) {
      case "ManufacturerInfo": blocks.push(<ManufacturerInfo key={name} {...props} />); break;
      case "SafetyWarnings": blocks.push(<SafetyWarnings key={name} {...props} />); break;
      case "CeDeclaration": blocks.push(<CeDeclaration key={name} {...props} />); break;
      case "EnergyLabelEU": blocks.push(<EnergyLabelEU key={name} {...props} />); break;
      case "EnergyGuideUS": blocks.push(<EnergyGuideUS key={name} {...props} />); break;
      case "ChargerPictogram": blocks.push(<ChargerPictogram key={name} {...props} />); break;
      case "FccInfo": blocks.push(<FccInfo key={name} {...props} />); break;
      case "Prop65Warning": blocks.push(<Prop65Warning key={name} {...props} />); break;
      case "WarrantyLink": blocks.push(<WarrantyLink key={name} {...props} />); break;
      case "BatteryInfo": blocks.push(<BatteryInfo key={name} {...props} profile={market.profile} />); break;
      case "WeeeNotice": blocks.push(<WeeeNotice key={name} {...props} />); break;
      case "JewelryDisclosure": blocks.push(<JewelryDisclosure key={name} {...props} />); break;
      case "AllergenStatement": blocks.push(<AllergenStatement product={product} tc={tc} key={name} />); break;
      case "PerishableNotice": blocks.push(<PerishableNotice key={name} {...props} />); break;
      default: break;
    }
  }
  // Components return null without data: render the section only when at least one has something to say.
  if (!hasAnyData(product, activeComponents(market))) return null;
  const headingId = `compliance-${product.id}`;
  return (
    <section className={styles.section} aria-labelledby={headingId} data-market={market.profile}>
      <h2 id={headingId} className={styles.title}>{tc("section.title")}</h2>
      {blocks}
    </section>
  );
}

const DATA_OF: Partial<Record<string, (p: Product) => boolean>> = {
  ManufacturerInfo: (p) => !!p.compliance?.manufacturer,
  SafetyWarnings: (p) => !!p.compliance?.safetyWarnings?.length,
  CeDeclaration: (p) => !!p.compliance?.ceDeclarationUrl,
  EnergyLabelEU: (p) => !!p.compliance?.energyLabelEu,
  EnergyGuideUS: (p) => !!p.compliance?.energyGuideUs,
  ChargerPictogram: (p) => !!p.compliance?.charger,
  FccInfo: (p) => !!p.compliance?.fcc,
  Prop65Warning: (p) => !!p.compliance?.prop65?.required,
  WarrantyLink: (p) => !!p.compliance?.warrantyUrl,
  BatteryInfo: (p) => !!p.compliance?.battery,
  WeeeNotice: (p) => !!p.compliance?.weee,
  JewelryDisclosure: (p) => !!p.compliance?.jewelry,
  AllergenStatement: (p) => !!p.foodInfo,
  PerishableNotice: (p) => !!p.compliance?.food,
};

function hasAnyData(product: Product, components: string[]): boolean {
  return components.some((c) => DATA_OF[c]?.(product) ?? false);
}

export const ComplianceSection = overridable("ComplianceSection", ComplianceSectionImpl);

// ---------------------------------------------------------------------------
// price presentation per market (FR-014-06)
// ---------------------------------------------------------------------------

/**
 * Note under the product price: US net price + "plus applicable tax"; EU "price includes VAT" and the energy class
 * arrow next to the price (energy label rule). Mandatory fees are part of the shown price (SB 478) - the template
 * never adds separate fees.
 */
export function MarketPriceNote({ product }: { product?: Product }) {
  const { market, tc, active } = useCompliance();
  if (!market) return null;
  const energy = active.has("EnergyLabelEU") ? product?.compliance?.energyLabelEu : undefined;
  const note = active.has("PriceTaxNote") || market.priceDisplay === "net-plus-tax" ? tc("price.plusTax") : tc("price.inclVat");
  return (
    <p className={styles.priceNote} data-price-display={market.priceDisplay}>
      {energy ? <EnergyClassArrow energy={energy} tc={tc} /> : null}
      <span>{note}</span>
    </p>
  );
}

// ---------------------------------------------------------------------------
// US privacy (FR-014-07)
// ---------------------------------------------------------------------------

/** Browser GPC signal (navigator.globalPrivacyControl). False on the server. */
export function gpcEnabled(): boolean {
  return typeof navigator !== "undefined" && (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
}

/**
 * Whether advertising/marketing tags may load: never with a GPC signal (request header or browser), otherwise only
 * after explicit marketing consent. Conservative on purpose: satisfies the EU opt-in and the US GPC opt-out at once.
 */
export function marketingAllowed(consent: { marketing: boolean } | null | undefined, gpc: boolean): boolean {
  return !gpc && consent?.marketing === true;
}

/** "Your Privacy Choices" footer link with the CPRA opt-out icon; also announces a detected GPC signal. */
export function PrivacyChoicesLink() {
  const { Link, urls, gpc: serverGpc } = useStorefront();
  const { tc, active } = useCompliance();
  const [browserGpc, setBrowserGpc] = useState(false);
  useEffect(() => setBrowserGpc(gpcEnabled()), []);
  if (!active.has("PrivacyChoicesLink")) return null;
  const gpc = serverGpc === true || browserGpc;
  return (
    <li className={styles.privacyChoices}>
      <Link to={`${urls.page(urls.pages.privacy)}#your-privacy-choices`}>
        <svg viewBox="0 0 30 14" width="30" height="14" aria-hidden="true" className={styles.privacyIcon}>
          <rect x="0.5" y="0.5" width="29" height="13" rx="6.5" fill="none" stroke="currentColor" />
          <path d="M15 1h8a6 6 0 010 12h-8z" fill="currentColor" />
          <path d="M5 7l2 2 4-4" stroke="currentColor" strokeWidth="1.4" fill="none" />
          <path d="M19 5l4 4M23 5l-4 4" stroke="var(--color-bg)" strokeWidth="1.4" fill="none" />
        </svg>
        {tc("privacy.choices")}
      </Link>
      {gpc && active.has("GpcSignal") ? <p className={styles.gpc}>{tc("privacy.gpc")}</p> : null}
    </li>
  );
}
