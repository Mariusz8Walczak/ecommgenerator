import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { addFirstProductToCart, categoryPrefix, firstHref, names, open, productPrefix, seriousViolations, urls } from "./helpers";

/**
 * NFR-015-01: axe-core (WCAG 2.0-2.2 A/AA) on every page type of the template x 2 viewports: 0 serious/critical.
 * FR-015-01: one h1, landmarks, skip link. Page types without a route in this storefront (account, blog, faq: the
 * platform or a later module renders them) are covered by the 404 page they currently resolve to.
 */
type Resolve = (page: Page) => Promise<string>;

const fromHome = (prefix: string): Resolve => async (page) => {
  await open(page, urls.home);
  return firstHref(page, prefix);
};

const withCart = (path: string): Resolve => async (page) => {
  await addFirstProductToCart(page);
  return path;
};

const PAGES: { type: string; path: Resolve }[] = [
  { type: "home", path: async () => urls.home },
  { type: "category", path: fromHome(categoryPrefix) },
  { type: "search", path: async () => urls.search("a") },
  { type: "product", path: fromHome(productPrefix) },
  { type: "cart (empty)", path: async () => urls.cart },
  { type: "cart", path: withCart(urls.cart) },
  { type: "checkout", path: withCart(urls.checkout) },
  {
    type: "blog post",
    path: async (page) => {
      await open(page, urls.home);
      return (await page.locator(`main a[href^="${urls.post("x").slice(0, -1)}"]`).first().getAttribute("href", { timeout: 2000 }).catch(() => null)) ?? "";
    },
  },
  { type: "cms (about)", path: async () => urls.page(urls.pages.about) },
  { type: "contact", path: async () => urls.page(urls.pages.contact) },
  { type: "accessibility statement", path: async () => urls.page(urls.pages.accessibility) },
  { type: "thank you", path: async () => urls.thankYou("DEMO-1001") },
  { type: "404", path: async () => "/this-page-does-not-exist" },
];

test.describe("axe-core: page types @axe @a11y", () => {
  for (const p of PAGES) {
    test(`${p.type}: no serious/critical violations, one h1, landmarks`, async ({ page }) => {
      const path = await p.path(page);
      test.skip(path === "", "this preset's home has no blog section");
      await open(page, path);
      expect(await seriousViolations(page)).toEqual([]);
      await expect(page.locator("h1")).toHaveCount(1);
      await expect(page.getByRole("banner")).toHaveCount(1);
      await expect(page.getByRole("main")).toHaveCount(1);
      await expect(page.getByRole("contentinfo")).toHaveCount(1);
      expect(await page.locator("nav:not([aria-label])").count(), "every nav has a label").toBe(0);
      // Skip link is the first tab stop and targets main.
      await page.keyboard.press("Tab");
      await expect(page.locator(":focus")).toHaveAccessibleName(names.skip);
      await expect(page.locator(":focus")).toHaveAttribute("href", "#main");
    });
  }
});

test.describe("axe-core: open widgets @axe @a11y", () => {
  test("mini-cart dialog", async ({ page }) => {
    await addFirstProductToCart(page);
    await page.getByRole("button", { name: /^(cart|koszyk)/i }).first().click();
    await expect(page.getByRole("dialog")).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("mega menu (desktop) / mobile menu (mobile)", async ({ page, isMobile }) => {
    await open(page, urls.home);
    if (isMobile) {
      await page.getByRole("button", { name: /^menu$/i }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
    } else {
      await page.getByRole("button", { name: names.shop }).click();
      await expect(page.getByRole("button", { name: names.shop })).toHaveAttribute("aria-expanded", "true");
    }
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("filter dialog (mobile)", async ({ page, isMobile }) => {
    test.skip(!isMobile, "the filter drawer exists on small screens only");
    await open(page, urls.home);
    await open(page, await firstHref(page, categoryPrefix));
    await page.getByRole("button", { name: names.filters }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
  });
});

test.describe("landmarks, links, console @axe @a11y", () => {
  test("best practice: all content in landmarks, landmarks uniquely labelled", async ({ page }) => {
    await open(page, urls.home);
    const r = await new AxeBuilder({ page }).withRules(["region", "landmark-unique", "heading-order"]).analyze();
    expect(r.violations.flatMap((v) => v.nodes.map((n) => `${v.id} -> ${n.target.join(" ")}`))).toEqual([]);
  });

  test("no dead internal links in header, footer and home; no console errors", async ({ page, request }) => {
    const errors: string[] = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await open(page, urls.home);
    const hrefs = await page.locator("a[href^='/']").evaluateAll((as) => [...new Set(as.map((a) => a.getAttribute("href")!))]);
    const dead: string[] = [];
    for (const href of hrefs) if ((await request.get(href)).status() >= 400) dead.push(href);
    expect(dead).toEqual([]);
    expect(errors).toEqual([]);
  });
});
