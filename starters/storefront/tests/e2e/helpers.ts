import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page } from "@playwright/test";
import { urlsFor } from "@ecomm/template-atelier/paths";
import { shopConfig } from "../../app/lib/shop.config";

/** URLs of the shop under test, from the same path table the app uses (shop language). */
export const urls = urlsFor(shopConfig.locale);
export const shop = shopConfig;

/** Accessible names that differ per language (template catalogues: pl source, en). */
export const names = {
  addToCart: /^(add to cart|dodaj do koszyka)$/i,
  checkout: /^(check out|przejdź do zamówienia)$/i,
  skip: /^(skip to content|przejdź do treści)$/i,
  filters: /^(filters|filtry)/i,
  shop: /^(shop|sklep)$/i,
};

/** WCAG 2.0-2.2 A/AA rules (NFR-015-01). */
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/** Skip the consent banner (stored decision) - for journeys that are not about the banner itself. */
export async function acceptConsent(page: Page): Promise<void> {
  await page.addInitScript(() => window.localStorage.setItem("consent.v1", JSON.stringify({ analytics: false, marketing: false })));
}

/** Navigate and wait until the app is hydrated (client JS loaded, no pending requests). */
export async function open(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  await page.waitForFunction(() => document.readyState === "complete");
}

/** axe-core scan: returns serious/critical violations as readable lines (empty = pass). */
export async function seriousViolations(page: Page): Promise<string[]> {
  const result = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  return result.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .flatMap((v) => v.nodes.map((n) => `[${v.impact}] ${v.id}: ${v.help} -> ${n.target.join(" ")} ${n.failureSummary?.split("\n").slice(1, 2).join(" ") ?? ""}`));
}

/** Prefix of product URLs ("/products/"), to recognise product links. */
export const productPrefix = urls.product("x").slice(0, -1);
export const categoryPrefix = urls.category("x").slice(0, -1);

/** href of the first link in the page that starts with `prefix`. */
export async function firstHref(page: Page, prefix: string): Promise<string> {
  const href = await page.locator(`main a[href^="${prefix}"]`).first().getAttribute("href");
  if (!href) throw new Error(`No link starting with ${prefix} on ${page.url()}`);
  return href;
}

/** Puts one product in the cart through the UI (product page -> Add to cart) and closes the mini-cart. */
export async function addFirstProductToCart(page: Page): Promise<void> {
  await open(page, urls.home);
  await open(page, await firstHref(page, productPrefix));
  await page.getByRole("button", { name: names.addToCart }).first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
}

export interface FocusInfo {
  tag: string;
  text: string;
  href: string | null;
  landmark: string;
  inDialog: boolean;
  /** Focus indicator drawn (outline or box-shadow) and not clipped by an overflow container. */
  ringVisible: boolean;
  /** Centre of the element is not covered by another element (sticky header, bottom bar, sticky add-to-cart). */
  notObscured: boolean;
}

/** What has keyboard focus now, where it sits, and whether its focus is visible and unobscured (WCAG 2.4.7, 2.4.11). */
export async function focusInfo(page: Page): Promise<FocusInfo | null> {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return null;
    const cs = getComputedStyle(el);
    const width = parseFloat(cs.outlineWidth) || 0;
    const offset = parseFloat(cs.outlineOffset) || 0;
    const hasOutline = cs.outlineStyle !== "none" && width > 0;
    const hasShadow = cs.boxShadow !== "none";
    const r = el.getBoundingClientRect();
    // A visually hidden radio shows focus on its label, the search input on its form (:focus-within): look up 3 levels.
    const label = el.closest("label");
    let ringVisible = hasOutline || hasShadow;
    let ringEl: HTMLElement = el;
    for (let p = el.parentElement, i = 0; !ringVisible && p && i < 3; p = p.parentElement, i++) {
      const ps = getComputedStyle(p);
      if (ps.outlineStyle !== "none" && (parseFloat(ps.outlineWidth) || 0) > 0) {
        ringVisible = true;
        ringEl = p;
      }
    }
    if (ringVisible) {
      const rr = ringEl.getBoundingClientRect();
      const grow = ringEl === el ? offset + width : 2;
      const ring = { left: rr.left - grow, top: rr.top - grow, right: rr.right + grow, bottom: rr.bottom + grow };
      for (let p = ringEl.parentElement; p && p !== document.documentElement; p = p.parentElement) {
        const ps = getComputedStyle(p);
        if (ps.overflowX === "visible" && ps.overflowY === "visible") continue;
        const pr = p.getBoundingClientRect();
        const tol = 1;
        if (ring.left < pr.left - tol || ring.right > pr.right + tol || ring.top < pr.top - tol || ring.bottom > pr.bottom + tol) {
          // Clipped on some side: still visible when at least the inner part of the ring shows (negative offset).
          if (!(ringEl === el && offset + width <= 0)) ringVisible = false;
        }
      }
    }
    const target = label && r.width <= 1 ? label.getBoundingClientRect() : r;
    const cx = Math.min(Math.max(target.left + target.width / 2, 0), window.innerWidth - 1);
    const cy = Math.min(Math.max(target.top + target.height / 2, 0), window.innerHeight - 1);
    const hit = document.elementFromPoint(cx, cy);
    const notObscured = !!hit && (el.contains(hit) || hit.contains(el) || (label ? label.contains(hit) : false));
    const lm = el.closest("header, main, footer, nav, [role=dialog], section[aria-label]");
    return {
      tag: el.tagName.toLowerCase(),
      text: (el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 60),
      href: el.getAttribute("href"),
      landmark: el.closest("[role=dialog]") ? "dialog" : el.closest("header") ? "header" : el.closest("main") ? "main" : el.closest("footer") ? "footer" : (lm?.tagName.toLowerCase() ?? "none"),
      inDialog: !!el.closest("[role=dialog]"),
      ringVisible,
      notObscured,
    };
  });
}

/** Tabs forward until `match` holds (max `limit` presses); every stop must have a visible, unobscured focus. */
export async function tabUntil(page: Page, match: (f: FocusInfo) => boolean, limit = 120): Promise<FocusInfo[]> {
  const seen: FocusInfo[] = [];
  for (let i = 0; i < limit; i++) {
    await page.keyboard.press("Tab");
    const f = await focusInfo(page);
    if (!f) continue;
    seen.push(f);
    expect(f.ringVisible, `focus indicator visible on <${f.tag}> "${f.text}"`).toBe(true);
    expect(f.notObscured, `focused <${f.tag}> "${f.text}" not hidden by sticky content`).toBe(true);
    if (match(f)) return seen;
  }
  throw new Error(`Tab limit reached; last stops: ${seen.slice(-5).map((s) => `${s.tag}:${s.text}`).join(" | ")}`);
}

export async function isInViewport(locator: Locator): Promise<boolean> {
  return locator.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return r.bottom > 0 && r.top < window.innerHeight;
  });
}
