import { expect, test } from "@playwright/test";
import { acceptConsent, addFirstProductToCart, categoryPrefix, firstHref, focusInfo, names, open, productPrefix, tabUntil, urls, type FocusInfo } from "./helpers";

/** Order of page regions in the tab sequence: header -> main -> footer (dialogs are separate). */
const REGION_ORDER = ["header", "main", "footer"];
function expectRegionOrder(stops: FocusInfo[]) {
  const ranks = stops.map((s) => REGION_ORDER.indexOf(s.landmark)).filter((r) => r >= 0);
  for (let i = 1; i < ranks.length; i++) expect(ranks[i]!, `tab order goes header -> main -> footer (${stops.map((s) => s.landmark).join(",")})`).toBeGreaterThanOrEqual(ranks[i - 1]!);
}

test.describe("keyboard @a11y", () => {
  test.beforeEach(async ({ page }) => acceptConsent(page));

  // NFR-015-03: home -> product -> add to cart -> mini-cart -> checkout without a mouse.
  test("home to checkout with the keyboard only", async ({ page }) => {
    await open(page, urls.home);

    // 1. Skip link first, it moves focus to <main>.
    await page.keyboard.press("Tab");
    const skip = await focusInfo(page);
    expect(skip?.text).toMatch(names.skip);
    expect(skip?.ringVisible).toBe(true);
    await page.keyboard.press("Enter");
    await expect(page.locator("main")).toBeFocused();

    // 2. Tab to the first product in the page and open it.
    const toProduct = await tabUntil(page, (f) => f.tag === "a" && (f.href ?? "").startsWith(productPrefix));
    expect(toProduct.every((s) => s.landmark === "main"), "after skipping, focus stays in main").toBe(true);
    await Promise.all([page.waitForURL((u) => u.pathname.startsWith(productPrefix)), page.keyboard.press("Enter")]);
    await page.waitForLoadState("networkidle");

    // 3. Product page: Tab from the top (header -> main), add to cart with Enter.
    const toAdd = await tabUntil(page, (f) => f.tag === "button" && names.addToCart.test(f.text));
    expectRegionOrder(toAdd);
    await page.keyboard.press("Enter");

    // 4. Mini-cart opens as a dialog with focus inside; the addition is announced in the live region.
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect.poll(async () => (await focusInfo(page))?.inDialog).toBe(true);
    await expect(page.getByRole("status").filter({ hasText: /added to cart|dodano do koszyka/i })).toHaveCount(1);

    // 5. Tab (trapped in the dialog) to "Check out" and follow it.
    const toCheckout = await tabUntil(page, (f) => f.tag === "a" && names.checkout.test(f.text), 30);
    expect(toCheckout.every((s) => s.inDialog), "focus is trapped in the mini-cart").toBe(true);
    await Promise.all([page.waitForURL((u) => u.pathname === urls.checkout || !u.host.startsWith("localhost")), page.keyboard.press("Enter")]);
    // Hosted checkout (Shopify) leaves our origin; the mock platform renders our checkout page.
    if (new URL(page.url()).host.startsWith("localhost")) await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  // FR-015-08: Esc closes the mini-cart and focus returns to the button that opened it.
  test("mini-cart: Esc closes and returns focus", async ({ page }) => {
    await addFirstProductToCart(page);
    const cartButton = page.getByRole("banner").getByRole("button", { name: /^(cart|koszyk)/i });
    await cartButton.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(cartButton).toBeFocused();
  });

  // FR-015-02: disclosure mega menu - button with aria-expanded, Enter opens, Esc closes and returns focus.
  test("mega menu is a disclosure", async ({ page, isMobile }) => {
    test.skip(isMobile, "desktop navigation");
    await open(page, urls.home);
    const button = page.getByRole("button", { name: names.shop });
    await button.hover();
    await expect(button, "hover alone does not open the menu").toHaveAttribute("aria-expanded", "false");
    await button.focus();
    await page.keyboard.press("Enter");
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Tab");
    expect((await focusInfo(page))?.href ?? "").toMatch(new RegExp(`^${categoryPrefix}`));
    await page.keyboard.press("Escape");
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await expect(button).toBeFocused();
  });

  // FR-015-07: filter drawer on mobile is a dialog with a focus trap and Esc; focus returns to "Filters".
  test("filter dialog traps focus and closes with Esc", async ({ page, isMobile }) => {
    test.skip(!isMobile, "the filter drawer exists on small screens only");
    await open(page, urls.home);
    await open(page, await firstHref(page, categoryPrefix));
    const filters = page.getByRole("button", { name: names.filters });
    await filters.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog")).toBeVisible();
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press("Tab");
      expect((await focusInfo(page))?.inDialog, "Tab stays in the filter dialog").toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(filters).toBeFocused();
  });

  // FR-015-07: the result count is a polite live region; choosing a filter keeps focus on it and updates the count.
  test("filtering announces the result count and keeps focus", async ({ page, isMobile }) => {
    test.skip(isMobile, "desktop sidebar filters");
    await open(page, urls.home);
    await open(page, await firstHref(page, categoryPrefix));
    const status = page.getByRole("status").filter({ hasText: /\d/ }).first();
    await expect(status).toHaveAttribute("aria-live", "polite");
    const filter = page.locator("main aside fieldset a").first();
    const label = (await filter.textContent()) ?? "";
    await filter.focus();
    await page.keyboard.press("Enter");
    await page.waitForLoadState("networkidle");
    await expect(page.locator(":focus")).toHaveText(label);
    await expect(page.locator(":focus")).toHaveAttribute("aria-current", "true");
    await expect(status).toHaveText(/\d/);
  });
});

test.describe("focus not obscured (FR-015-03) @a11y", () => {
  test.beforeEach(async ({ page }) => acceptConsent(page));
  for (const kind of ["product", "category"] as const) {
    test(`${kind} page: every tab stop is visible and not under sticky bars`, async ({ page }) => {
      await open(page, urls.home);
      await open(page, await firstHref(page, kind === "product" ? productPrefix : categoryPrefix));
      // tabUntil asserts visibility at every stop; walk 60 stops or to the footer.
      await tabUntil(page, (f) => f.landmark === "footer", 60).catch((e: Error) => {
        if (!/Tab limit/.test(e.message)) throw e;
      });
    });
  }
});

test.describe("cart page @a11y", () => {
  test("quantity and remove are reachable and labelled", async ({ page }) => {
    await acceptConsent(page);
    await addFirstProductToCart(page);
    await open(page, urls.cart);
    await expect(page.getByRole("spinbutton").first()).toHaveAccessibleName(/.+/);
    await expect(page.getByRole("button", { name: /^(remove|usuń)$/i }).first()).toBeVisible();
  });
});
