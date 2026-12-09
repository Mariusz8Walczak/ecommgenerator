import { useEffect, useState } from "react";
import { useStorefront } from "../context/StorefrontContext.js";
import { gpcEnabled } from "./Compliance.js";
import ui from "./ui.module.css";
import styles from "./ConsentBanner.module.css";

const KEY = "consent.v1";

export type ConsentState = { analytics: boolean; marketing: boolean };

/**
 * Inline, parser-blocking (a few bytes): a stored decision hides the server-rendered banner before the first paint, so
 * returning visitors never see it flash. Runs before React; React never renders the html attribute it sets.
 */
const HIDE_IF_DECIDED = `try{if(localStorage.getItem(${JSON.stringify(KEY)})!==null)document.documentElement.setAttribute("data-consent-decided","")}catch(e){}`;

/**
 * Minimal consent banner (Consent Mode v2 signals are emitted by the shell via onChange).
 * Server-rendered (position: fixed, so no CLS) and painted with the first HTML instead of after hydration: a banner that
 * appeared only after hydration became the page's LCP element on mobile (LCP = hydration time). After hydration the
 * stored decision removes it from the DOM.
 */
export function ConsentBanner({ onChange }: { onChange?: (s: ConsentState) => void }) {
  const { t, Link, urls } = useStorefront();
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    setVisible(window.localStorage.getItem(KEY) === null);
  }, []);
  if (!visible) return null;
  const decide = (choice: ConsentState) => {
    // GPC (FR-014-07): a Global Privacy Control signal is an opt-out of sale/sharing - marketing stays off.
    const s = gpcEnabled() ? { ...choice, marketing: false } : choice;
    window.localStorage.setItem(KEY, JSON.stringify(s));
    onChange?.(s);
    setVisible(false);
  };
  return (
    <>
    <script dangerouslySetInnerHTML={{ __html: HIDE_IF_DECIDED }} />
    <section className={styles.banner} aria-label={t("consent.title")}>
      <div>
        <h2 className={styles.title}>{t("consent.title")}</h2>
        <p className={styles.body}>
          {t("consent.body")} <Link to={urls.page(urls.pages.privacy)}>{t("footer.privacy")}</Link>
        </p>
      </div>
      <div className={styles.actions}>
        <button type="button" className={ui.buttonGhost} onClick={() => decide({ analytics: false, marketing: false })}>{t("consent.reject")}</button>
        <button type="button" className={ui.button} onClick={() => decide({ analytics: true, marketing: true })}>{t("consent.accept")}</button>
      </div>
    </section>
    </>
  );
}
