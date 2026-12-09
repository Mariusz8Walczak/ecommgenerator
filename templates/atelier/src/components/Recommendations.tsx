/**
 * Recommendation widgets (PRD-013, ADR-011, NFR-013-01/03).
 *
 * - The heading comes ONLY from `source` through RECOMMENDATION_LABEL_KEYS (FR-013-02): components take no free
 *   heading text, so e.g. a `related` list can never be shown as "Customers also bought". Presets may reword a
 *   key (lumen-editorial: complementary -> "Complete the set"), never move a list to another source's key.
 * - Lazy: RecommendationSlot renders a placeholder with reserved height and mounts the widget (and its images)
 *   only when it nears the viewport; the data promise comes from the route loader (streamed, never blocks LCP).
 * - Carousel: scroll buttons (alternative to dragging, WCAG 2.5.7), targets >= 24 px (2.5.8), no autoplay,
 *   native scroll + snap, reduced motion respected.
 * - `data-item-list-id={source}` marks lists for analytics (FR-013-10, wired once the shell has a consent-aware hook).
 */
import { Component, Suspense, use, useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { addMoney, formatMoney, type Money, type Product, type ProductSummary, type RecommendationSource, type Recommendations } from "@ecomm/storefront-kit";
import { overridable, useStorefront } from "../context/StorefrontContext.js";
import type { MessageKey } from "../i18n/index.js";
import { Icon } from "./Icon.js";
import { ProductCard } from "./ProductCard.js";
import ui from "./ui.module.css";
import styles from "./Recommendations.module.css";

/** FR-013-02: the only way to a widget heading. */
export const RECOMMENDATION_LABEL_KEYS: Readonly<Record<RecommendationSource, MessageKey>> = {
  alsoBought: "recommendations.alsoBought",
  complementary: "recommendations.complementary",
  related: "recommendations.related",
  buyAgain: "recommendations.buyAgain",
  compatible: "recommendations.compatible",
  recentlyViewed: "recommendations.recentlyViewed",
};

export type RecommendationsInput = Promise<Recommendations | null> | Recommendations | null | undefined;

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export interface RecommendationCarouselProps {
  recommendations: Recommendations;
}

function RecommendationCarouselImpl({ recommendations }: RecommendationCarouselProps) {
  const { t, capabilities } = useStorefront();
  const headingId = useId();
  const listId = useId();
  const track = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });
  const update = useCallback(() => {
    const el = track.current;
    if (!el) return;
    setEdges({ start: el.scrollLeft <= 1, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 1 });
  }, []);
  useEffect(() => {
    update();
    const el = track.current;
    el?.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      el?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [update]);
  if (!capabilities.recommendations || recommendations.items.length === 0) return null;
  const scroll = (dir: -1 | 1) => {
    const el = track.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.9, behavior: prefersReducedMotion() ? "auto" : "smooth" });
  };
  return (
    <section className={`${ui.section} ${styles.widget}`} aria-labelledby={headingId} data-item-list-id={recommendations.source}>
      <div className={ui.sectionHead}>
        <h2 id={headingId}>{t(RECOMMENDATION_LABEL_KEYS[recommendations.source])}</h2>
        <div className={styles.controls}>
          <button type="button" className={styles.scrollButton} aria-controls={listId} aria-label={t("recommendations.prev")} disabled={edges.start} onClick={() => scroll(-1)}>
            <Icon name="chevronLeft" size={20} />
          </button>
          <button type="button" className={styles.scrollButton} aria-controls={listId} aria-label={t("recommendations.next")} disabled={edges.end} onClick={() => scroll(1)}>
            <Icon name="chevronRight" size={20} />
          </button>
        </div>
      </div>
      <ul id={listId} ref={track} className={styles.track}>
        {recommendations.items.map((p) => (
          <li key={p.id} className={styles.slide}>
            <ProductCard product={p} variant="compact" />
          </li>
        ))}
      </ul>
    </section>
  );
}

export const RecommendationCarousel = overridable("RecommendationCarousel", RecommendationCarouselImpl);

/** FR-013-06 bundle: the page product (single in-stock variant only) + quick-addable co-purchases, max 3. */
export function bundleItems(product: Product | undefined, items: ProductSummary[]): BundleItem[] {
  const anchorVariant = product && product.variants.length === 1 && product.variants[0]!.inStock ? product.variants[0]! : undefined;
  const out: BundleItem[] = [
    ...(product && anchorVariant ? [{ id: product.id, name: product.name, price: anchorVariant.price, variantId: anchorVariant.id, anchor: true }] : []),
    ...items
      .filter((s): s is ProductSummary & { quickAddVariantId: string } => s.inStock && !!s.quickAddVariantId && s.id !== product?.id)
      .map((s) => ({ id: s.id, name: s.name, price: s.price, variantId: s.quickAddVariantId, anchor: false })),
  ].slice(0, 3);
  return out.length >= 2 && out.some((i) => !i.anchor) ? out : [];
}

export interface BundleItem {
  id: string;
  name: string;
  price: Money;
  variantId: string;
  anchor: boolean;
}

export interface FrequentlyBoughtTogetherProps {
  /** The product on the page; joins the bundle when it is a single in-stock variant. */
  product?: Product;
  /** Must be co-purchase data (source alsoBought) - anything else renders nothing (ADR-011). */
  recommendations: Recommendations;
}

/** FR-013-06: up to 3 products, checkboxes (checked by default), live total, one "add selected" action. */
function FrequentlyBoughtTogetherImpl({ product, recommendations }: FrequentlyBoughtTogetherProps) {
  const { t, locale, cartActions, cartBusy, capabilities } = useStorefront();
  const headingId = useId();
  const items = bundleItems(product, recommendations.items);
  const [unchecked, setUnchecked] = useState<ReadonlySet<string>>(new Set());
  const [added, setAdded] = useState(false);
  if (!capabilities.recommendations || recommendations.source !== "alsoBought" || items.length === 0) return null;
  const selected = items.filter((i) => !unchecked.has(i.id));
  const total = selected.reduce<Money>((sum, i) => addMoney(sum, i.price), { amount: 0, currency: items[0]!.price.currency });
  const toggle = (id: string) => {
    setAdded(false);
    setUnchecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const addSelected = async () => {
    const lines = selected.map((i) => ({ variantId: i.variantId, quantity: 1 }));
    if (cartActions.addMany) await cartActions.addMany(lines);
    else for (const l of lines) await cartActions.add(l.variantId, l.quantity);
    setAdded(true);
  };
  return (
    <section className={`${ui.section} ${styles.widget}`} aria-labelledby={headingId} data-item-list-id={recommendations.source}>
      <div className={ui.sectionHead}><h2 id={headingId}>{t("recommendations.frequentlyBoughtTogether")}</h2></div>
      <fieldset className={styles.bundle}>
        <legend className="visually-hidden">{t("recommendations.frequentlyBoughtTogether")}</legend>
        <ul className={styles.bundleList}>
          {items.map((i) => {
            const id = `${headingId}-${i.id}`;
            return (
              <li key={i.id} className={styles.bundleItem}>
                <input id={id} type="checkbox" className={styles.check} checked={!unchecked.has(i.id)} onChange={() => toggle(i.id)} />
                <label htmlFor={id}>
                  {i.anchor ? <span className={styles.thisItem}>{t("recommendations.thisItem")}: </span> : null}
                  <span>{i.name}</span> <span className={styles.price}>{formatMoney(i.price, locale)}</span>
                </label>
              </li>
            );
          })}
        </ul>
        <p className={styles.total} aria-live="polite" aria-atomic="true">
          {t("recommendations.selectedTotal", { count: selected.length, total: formatMoney(total, locale) })}
          {added ? <span className={styles.added}> {t("recommendations.added")}</span> : null}
        </p>
        <button type="button" className={ui.button} disabled={cartBusy || selected.length === 0} onClick={() => void addSelected()}>
          {t("recommendations.addSelected")}
        </button>
      </fieldset>
    </section>
  );
}

export const FrequentlyBoughtTogether = overridable("FrequentlyBoughtTogether", FrequentlyBoughtTogetherImpl);

/** Renders `fallback` instead of the subtree when it throws (a failed recommendation never breaks the page). */
class Quiet extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

function Placeholder({ label }: { label: string }) {
  return <div className={styles.placeholder} role="presentation" aria-hidden="true" data-label={label} />;
}

function Resolved({ load, children }: { load: RecommendationsInput; children: (r: Recommendations) => ReactNode }) {
  const r = load instanceof Promise ? use(load) : load;
  return r && r.items.length > 0 ? <>{children(r)}</> : null;
}

/** Mounts children once the slot is within ~one screen of the viewport (no IntersectionObserver -> at once). */
function useNearViewport(): [React.RefObject<HTMLDivElement | null>, boolean] {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (near) return;
    if (typeof IntersectionObserver === "undefined" || !ref.current) {
      setNear(true);
      return;
    }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setNear(true);
        io.disconnect();
      }
    }, { rootMargin: "400px 0px" });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [near]);
  return [ref, near];
}

export interface RecommendationSlotProps {
  load: RecommendationsInput;
  children: (r: Recommendations) => ReactNode;
}

/**
 * NFR-013-01: below-the-fold widget. Server and first client render: an empty box with reserved height (no CLS
 * where it is visible, no images loaded); near the viewport: the widget, or nothing when there are no items.
 */
export function RecommendationSlot({ load, children }: RecommendationSlotProps) {
  const { t, capabilities } = useStorefront();
  const [ref, near] = useNearViewport();
  if (!capabilities.recommendations || load == null) return null;
  return (
    <div ref={ref} className={near ? styles.slot : `${styles.slot} ${styles.reserved}`}>
      {near ? (
        <Quiet>
          <Suspense fallback={<Placeholder label={t("recommendations.loading")} />}>
            <Resolved load={load}>{children}</Resolved>
          </Suspense>
        </Quiet>
      ) : (
        <Placeholder label={t("recommendations.loading")} />
      )}
    </div>
  );
}

/** Data for the product page widgets; each entry is a loader promise (or value) of one intent. */
export interface ProductRecommendationSlots {
  compatible?: RecommendationsInput;
  alsoBought?: RecommendationsInput;
  complementary?: RecommendationsInput;
  related?: RecommendationsInput;
}

/**
 * Product page (FR-012-05: >= 2 widgets from different sources when the data exists): compatible accessories,
 * "Frequently bought together" + "Customers also bought" (rest of the co-purchase list), pairs-with, you-may-also-like.
 */
export function ProductRecommendations({ product, slots }: { product: Product; slots: ProductRecommendationSlots }) {
  return (
    <>
      <RecommendationSlot load={slots.compatible}>{(r) => <RecommendationCarousel recommendations={r} />}</RecommendationSlot>
      <RecommendationSlot load={slots.alsoBought}>
        {(r) => {
          const bundle = new Set(bundleItems(product, r.items).map((i) => i.id));
          const rest = { ...r, items: r.items.filter((s) => !bundle.has(s.id)) };
          return (
            <>
              <FrequentlyBoughtTogether product={product} recommendations={r} />
              <RecommendationCarousel recommendations={rest} />
            </>
          );
        }}
      </RecommendationSlot>
      <RecommendationSlot load={slots.complementary}>{(r) => <RecommendationCarousel recommendations={r} />}</RecommendationSlot>
      <RecommendationSlot load={slots.related}>{(r) => <RecommendationCarousel recommendations={r} />}</RecommendationSlot>
    </>
  );
}

/** Cart page (FR-012-05: >= 1 widget). The shell passes one list (e.g. alsoBought, falling back to related). */
export function CartRecommendations({ load }: { load: RecommendationsInput }) {
  return <RecommendationSlot load={load}>{(r) => <RecommendationCarousel recommendations={r} />}</RecommendationSlot>;
}
