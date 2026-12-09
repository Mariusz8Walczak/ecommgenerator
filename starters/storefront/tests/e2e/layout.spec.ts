import { expect, test } from "@playwright/test";
import { acceptConsent, addFirstProductToCart, categoryPrefix, firstHref, open, productPrefix, urls } from "./helpers";

/**
 * FR-015-13: reflow at 320 CSS px without horizontal scrolling; FR-015-12 text spacing (1.4.12) does not cut content;
 * FR-015-06: carousels have buttons and nothing auto-advances; FR-015-04: carousel and dialog controls >= 24 px.
 */
test.describe("reflow 320 px @a11y", () => {
  test.use({ viewport: { width: 320, height: 640 } });
  test.beforeEach(async ({ page }) => acceptConsent(page));

  const pages: [string, (page: import("@playwright/test").Page) => Promise<string>][] = [
    ["home", async () => urls.home],
    ["category", async (page) => (await open(page, urls.home), firstHref(page, categoryPrefix))],
    ["product", async (page) => (await open(page, urls.home), firstHref(page, productPrefix))],
    ["cart", async (page) => (await addFirstProductToCart(page), urls.cart)],
    ["checkout", async (page) => (await addFirstProductToCart(page), urls.checkout)],
    ["accessibility statement", async () => urls.page(urls.pages.accessibility)],
  ];
  for (const [name, path] of pages) {
    test(`${name}: no horizontal scrolling, also with WCAG text spacing`, async ({ page }) => {
      await open(page, await path(page));
      const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      // Elements sticking out on the right, for a readable failure.
      const culprits = () =>
        page.evaluate(() =>
          Array.from(document.querySelectorAll("body *"))
            .filter((el) => el.getBoundingClientRect().right > document.documentElement.clientWidth + 1 && !el.closest("[class*=carousel], [class*=categoryBar], [class*=thumbs], [class*=track]"))
            .slice(0, 5)
            .map((el) => `${el.tagName.toLowerCase()}.${el.className}`),
        );
      expect(await overflow(), `page wider than 320 px: ${(await culprits()).join(", ")}`).toBeLessThanOrEqual(0);
      await page.addStyleTag({ content: "* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; } p { margin-bottom: 2em !important; }" });
      expect(await overflow(), `page wider than 320 px with text spacing: ${(await culprits()).join(", ")}`).toBeLessThanOrEqual(0);
      // Wide fallback fonts (Linux CI has no Segoe UI / system-ui metrics like Windows): Verdana/DejaVu Sans are among the widest.
      await page.addStyleTag({ content: '* { font-family: Verdana, "DejaVu Sans", sans-serif !important; }' });
      expect(await overflow(), `page wider than 320 px with a wide font: ${(await culprits()).join(", ")}`).toBeLessThanOrEqual(0);
    });
  }
});

test.describe("carousels and motion @a11y", () => {
  test.beforeEach(async ({ page }) => acceptConsent(page));

  test("product rails have previous/next buttons and do not move by themselves", async ({ page }) => {
    await open(page, urls.home);
    const next = page.getByRole("button", { name: /^(next products|następne produkty)/i }).first();
    test.skip((await next.count()) === 0, "preset home has no product rail");
    const rail = page.locator("main section ul").filter({ has: page.locator(`a[href^="${productPrefix}"]`) }).first();
    const start = await rail.evaluate((el) => el.scrollLeft);
    await page.waitForTimeout(1500);
    expect(await rail.evaluate((el) => el.scrollLeft), "no autoplay").toBe(start);
    const box = await next.boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(24);
    expect(box!.height).toBeGreaterThanOrEqual(24);
    if (await next.isEnabled()) {
      await next.click();
      await expect.poll(() => rail.evaluate((el) => el.scrollLeft)).toBeGreaterThan(start);
      await expect(page.getByRole("button", { name: /^(previous products|poprzednie produkty)/i }).first()).toBeEnabled();
    }
  });

  test("reduced motion turns transitions off", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, urls.home);
    const longest = await page.evaluate(() =>
      Math.max(0, ...Array.from(document.querySelectorAll("main *")).map((el) => parseFloat(getComputedStyle(el).transitionDuration) || 0)),
    );
    expect(longest).toBeLessThanOrEqual(0.001);
  });
});
