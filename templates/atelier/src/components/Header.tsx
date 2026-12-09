import { useEffect, useId, useRef, useState } from "react";
import { overridable, useStorefront } from "../context/StorefrontContext.js";
import { Icon } from "./Icon.js";
import { useDialog } from "./useDialog.js";
import ui from "./ui.module.css";
import styles from "./Header.module.css";

export type HeaderVariant = "logo-left" | "logo-center" | "category-bar";

export interface HeaderProps {
  variant?: HeaderVariant;
  /** Extra top-level links next to the shop menu. */
  links?: { label: string; href: string }[];
}

function SearchForm({ id, autoFocus }: { id: string; autoFocus?: boolean }) {
  const { t, urls } = useStorefront();
  return (
    <form role="search" action={urls.search()} method="get" className={styles.search}>
      <label htmlFor={id} className="visually-hidden">{t("header.search")}</label>
      <input id={id} name="q" type="search" placeholder={t("header.search")} className={styles.searchInput} autoFocus={autoFocus} />
      <button type="submit" className={styles.searchButton} aria-label={t("header.searchSubmit")}>
        <Icon name="search" size={20} />
      </button>
    </form>
  );
}

function MegaMenu() {
  const { categories, Link, urls, t } = useStorefront();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const ref = useRef<HTMLLIElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  // Disclosure pattern (FR-015-02): opened only by the button (click, Enter, Space) - never on hover alone; Esc closes
  // and returns focus to the button; clicking or tabbing outside closes it.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    const onClick = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const onFocus = (e: FocusEvent) => ref.current && e.target instanceof Node && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.addEventListener("click", onClick);
    document.addEventListener("focusin", onFocus);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("click", onClick);
      document.removeEventListener("focusin", onFocus);
    };
  }, [open]);
  const top = categories.filter((c) => !c.parentId);
  return (
    <li ref={ref} className={styles.megaItem}>
      <button ref={buttonRef} type="button" className={styles.navLink} aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((o) => !o)}>
        {t("nav.shop")} <Icon name="chevronDown" size={16} />
      </button>
      <div id={panelId} className={styles.megaPanel} hidden={!open}>
        <div className={ui.container}>
          <ul className={styles.megaGrid}>
            {top.map((c) => (
              <li key={c.id}>
                <Link to={urls.category(c.slug)} className={styles.megaCard} onClick={() => setOpen(false)}>
                  {c.image ? <img src={c.image.src} alt="" width={c.image.width} height={c.image.height} loading="lazy" /> : null}
                  <span>{c.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </li>
  );
}

function MobileMenu({ onClose }: { onClose: () => void }) {
  const { categories, Link, urls, t, shop } = useStorefront();
  const closeRef = useRef<HTMLButtonElement>(null);
  // Off-canvas menu = modal dialog: focus inside, Tab trapped, Esc closes, focus returns to the burger (FR-015-08).
  const dialogRef = useDialog<HTMLDivElement>(true, onClose, closeRef);
  return (
    <div className={styles.drawerRoot}>
      <div className={styles.overlay} onClick={onClose} />
      <div ref={dialogRef} className={styles.drawer} role="dialog" aria-modal="true" aria-label={t("header.menu")}>
        <div className={styles.drawerHead}>
          <strong>{shop.name}</strong>
          <button ref={closeRef} type="button" className={ui.iconButton} onClick={onClose} aria-label={t("header.close")}>
            <Icon name="close" />
          </button>
        </div>
        <SearchForm id="mobile-search" />
        <nav aria-label={t("header.menu")}>
        <ul className={styles.drawerList}>
          {categories.filter((c) => !c.parentId).map((c) => (
            <li key={c.id}>
              <Link to={urls.category(c.slug)} onClick={onClose}>{c.name}</Link>
            </li>
          ))}
          <li><Link to={urls.page(urls.pages.about)} onClick={onClose}>{t("footer.about")}</Link></li>
          <li><Link to={urls.page(urls.pages.contact)} onClick={onClose}>{t("footer.contact")}</Link></li>
        </ul>
        </nav>
      </div>
    </div>
  );
}

function HeaderImpl({ variant = "logo-left", links = [] }: HeaderProps) {
  const { shop, Link, urls, t, cart, capabilities, setCartDrawerOpen, categories } = useStorefront();
  const [menuOpen, setMenuOpen] = useState(false);
  const count = cart?.itemCount ?? 0;
  const logo = (
    <Link to={urls.home} className={styles.logo} aria-label={shop.name}>
      {shop.name}
    </Link>
  );
  return (
    <>
      {/* In a landmark (axe "region"): a labelled complementary region before the banner. */}
      {shop.announcement ? <aside className={styles.announcement} aria-label={t("a11y.announcement")}>{shop.announcement}</aside> : null}
      <header className={`${styles.header} ${styles[variant]}`}>
        <div className={`${ui.container} ${styles.row}`}>
          <button type="button" className={`${ui.iconButton} ${styles.burger}`} onClick={() => setMenuOpen(true)} aria-label={t("header.menu")}>
            <Icon name="menu" />
          </button>
          {variant !== "logo-center" ? logo : null}
          <nav className={styles.nav} aria-label={t("a11y.navMain")}>
            <ul className={styles.navList}>
              <MegaMenu />
              {links.map((l) => (
                <li key={l.href}><Link to={l.href} className={styles.navLink}>{l.label}</Link></li>
              ))}
            </ul>
          </nav>
          {variant === "logo-center" ? logo : null}
          <div className={styles.tools}>
            {variant !== "category-bar" ? null : <div className={styles.searchWide}><SearchForm id="header-search" /></div>}
            <Link to={urls.search()} className={`${ui.iconButton} ${styles.searchIcon}`} aria-label={t("header.search")}>
              <Icon name="search" />
            </Link>
            {capabilities.customerAccounts ? (
              <Link to={urls.account} className={`${ui.iconButton} ${styles.desktopOnly}`} aria-label={t("header.account")}>
                <Icon name="user" />
              </Link>
            ) : null}
            {capabilities.wishlist ? (
              <Link to={urls.wishlist} className={`${ui.iconButton} ${styles.desktopOnly}`} aria-label={t("header.wishlist")}>
                <Icon name="heart" />
              </Link>
            ) : null}
            {/* Name from content ("Cart (2)") so the visible count is part of the accessible name (WCAG 2.5.3). */}
            <button type="button" className={ui.iconButton} onClick={() => setCartDrawerOpen(true)}>
              <Icon name="bag" />
              <span className="visually-hidden">{t("header.cart")}{count > 0 ? " (" : ""}</span>
              {count > 0 ? <span className={ui.counter}>{count}</span> : null}
              {count > 0 ? <span className="visually-hidden">)</span> : null}
            </button>
          </div>
        </div>
        {variant === "category-bar" ? (
          <nav className={styles.categoryBar} aria-label={t("header.allCategories")}>
            <ul className={ui.container}>
              {categories.filter((c) => !c.parentId).map((c) => (
                <li key={c.id}><Link to={urls.category(c.slug)}>{c.name}</Link></li>
              ))}
            </ul>
          </nav>
        ) : null}
      </header>
      {menuOpen ? <MobileMenu onClose={() => setMenuOpen(false)} /> : null}
    </>
  );
}

export const Header = overridable("Header", HeaderImpl);

/** Bottom navigation bar on mobile (thumb-reachable shop, search, cart, account). */
export function MobileBottomNav() {
  const { Link, urls, t, cart, setCartDrawerOpen, categories } = useStorefront();
  const first = categories[0];
  return (
    <nav className={styles.bottomNav} aria-label={t("a11y.navQuick")}>
      <Link to={urls.home}><Icon name="home" /><span>{t("nav.home")}</span></Link>
      <Link to={first ? urls.category(first.slug) : urls.home}><Icon name="grid" /><span>{t("nav.shop")}</span></Link>
      <Link to={urls.search()}><Icon name="search" /><span>{t("header.searchSubmit")}</span></Link>
      <button type="button" onClick={() => setCartDrawerOpen(true)}>
        <Icon name="bag" /><span>{t("header.cart")} {cart?.itemCount ? `(${cart.itemCount})` : ""}</span>
      </button>
    </nav>
  );
}
