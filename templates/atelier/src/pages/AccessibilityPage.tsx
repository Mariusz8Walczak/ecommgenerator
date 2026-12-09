import { useStorefront } from "../context/StorefrontContext.js";
import { Breadcrumbs } from "../components/Breadcrumbs.js";
import ui from "../components/ui.module.css";
import styles from "./Pages.module.css";

/** EU/EEA countries: the European Accessibility Act (Directive 2019/882) applies to e-commerce services sold there. */
const EAA_COUNTRIES = new Set(["AT", "BE", "BG", "CY", "CZ", "DE", "DK", "EE", "ES", "FI", "FR", "GR", "HR", "HU", "IE", "IS", "IT", "LI", "LT", "LU", "LV", "MT", "NL", "NO", "PL", "PT", "RO", "SE", "SI", "SK"]);

/** Country of a shop locale ("pl-PL" -> "PL"); a locale without a region counts as Polish (the factory's default market). */
function countryOf(locale: string): string {
  return locale.split("-")[1]?.toUpperCase() ?? "PL";
}

/**
 * Accessibility statement (FR-015-16): conformance target, what the store does, known limitations (hosted checkout),
 * how to report a problem and the response time; for EU shops also the European Accessibility Act information (Annex V)
 * and the supervising authority. Built into the template so every shop has it from day one; the shell renders it when
 * the platform has no content page with the `urls.pages.accessibility` slug (platform content wins).
 */
export function AccessibilityPage() {
  const { t, urls, shop, capabilities, locale, Link } = useStorefront();
  const contacts = [shop.contactEmail, shop.contactPhone].filter((c): c is string => Boolean(c));
  const eu = EAA_COUNTRIES.has(countryOf(locale));
  return (
    <div className={ui.container}>
      <Breadcrumbs items={[{ label: t("nav.home"), href: urls.home }, { label: t("a11y.title") }]} />
      <article className={styles.prose}>
        <h1>{t("a11y.title")}</h1>
        <p>{t("a11y.intro", { shop: shop.name })}</p>
        <h2>{t("a11y.statusTitle")}</h2>
        <p>{t("a11y.status")}</p>
        <h2>{t("a11y.featuresTitle")}</h2>
        <p>{t("a11y.features")}</p>
        <h2>{t("a11y.limitsTitle")}</h2>
        {capabilities.checkout === "hosted" ? <p>{t("a11y.limitsHosted")}</p> : null}
        <p>{t("a11y.limitsGeneral")}</p>
        <h2>{t("a11y.feedbackTitle")}</h2>
        {contacts.length > 0 ? (
          <p>{t("a11y.feedback", { contact: contacts.join(" / ") })}</p>
        ) : (
          <p>
            <Link to={urls.page(urls.pages.contact)}>{t("a11y.feedbackNoContact")}</Link>
          </p>
        )}
        <p>{t("a11y.feedbackTime")}</p>
        {eu ? (
          <>
            <h2>{t("a11y.eaaTitle")}</h2>
            <p>{t("a11y.eaa")}</p>
            <p>{t("a11y.eaaAuthority")}</p>
          </>
        ) : null}
      </article>
    </div>
  );
}
