import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { createMockClient, mockCatalogFor, mockCatalogs, type MockCatalogId } from "@ecomm/storefront-kit/mock";
import { Layout, StorefrontProvider, defaultUrls, getPreset, presets, resolveHome, type LinkComponent } from "./index.js";
import { fillPath, pathTableFor, pathTables, urlsFor } from "./routing/paths.js";
import type { HomeSectionConfig } from "./sections/types.js";

const Link: LinkComponent = ({ to, children, ...rest }) => <a href={to} {...rest}>{children}</a>;
const POLISH = /[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/;

/** US showcase shops (PRD-012): preset -> mock catalogue. */
const SHOWCASE: Record<string, MockCatalogId> = { "circuit-spec": "electronics", "harvest-fresh": "grocery", "lumen-editorial": "jewellery" };

function renderLayout(locale: string) {
  const preset = getPreset("circuit-spec", locale);
  const client = createMockClient("electronics", locale);
  return renderToString(
    <StorefrontProvider
      locale={locale}
      currency={locale.startsWith("en") ? "USD" : "PLN"}
      messages={preset.messages}
      productUsps={preset.productUsps}
      capabilities={client.capabilities}
      shop={{ name: "Test" }}
      categories={[{ id: "c", slug: "headphones", name: "Headphones", productCount: 1 }]}
      cart={null}
      cartBusy={false}
      cartActions={{ add: async () => {}, update: async () => {}, remove: async () => {}, applyCoupon: async () => {} }}
      cartDrawerOpen={false}
      setCartDrawerOpen={() => {}}
      Link={Link}
    >
      <Layout header={{ variant: preset.headerVariant, links: preset.headerLinks }}>
        <p>body</p>
      </Layout>
    </StorefrontProvider>,
  );
}

function hrefsOf(home: HomeSectionConfig[], headerLinks: { href: string }[]): string[] {
  const out = headerLinks.map((l) => l.href);
  for (const s of home) {
    for (const k of ["cta", "secondaryCta", "viewAll"] as const) {
      const v = (s as Partial<Record<typeof k, { href: string }>>)[k];
      if (v) out.push(v.href);
    }
  }
  return out;
}

/** Matches an absolute href (without query) against the language's route patterns; returns the matched route + params. */
function matchRoute(locale: string, href: string): { route: string; params: Record<string, string> } | null {
  const path = href.split("?")[0]!;
  if (path === "/") return { route: "home", params: {} };
  for (const [route, pattern] of Object.entries(pathTableFor(locale).routes)) {
    const re = new RegExp(`^/${pattern.replace(/:(\w+)/g, "(?<$1>[^/]+)")}$`);
    const m = re.exec(path);
    if (m) return { route, params: { ...m.groups } };
  }
  return null;
}

describe("locale-aware URL paths", () => {
  it("Polish table reproduces the historical paths exactly", () => {
    const u = urlsFor("pl-PL");
    expect([u.category("a"), u.product("b"), u.page("c"), u.post("d"), u.search(), u.search("x y"), u.cart, u.checkout, u.thankYou("o1"), u.account, u.wishlist, u.cartApi, u.pickupPointsApi]).toEqual([
      "/kategoria/a", "/produkt/b", "/strona/c", "/blog/d", "/szukaj", "/szukaj?q=x%20y", "/koszyk", "/zamowienie", "/dziekujemy/o1", "/konto", "/ulubione", "/api/cart", "/api/paczkomaty",
    ]);
    expect(u.pages).toEqual({ about: "o-nas", contact: "kontakt", shippingReturns: "dostawa-i-zwroty", terms: "regulamin", privacy: "polityka-prywatnosci", accessibility: "dostepnosc" });
    expect(defaultUrls.cart).toBe("/koszyk");
    expect(urlsFor("de-DE").cart).toBe("/koszyk"); // unknown language -> Polish, like the message catalogues
  });

  it("English table: Shopify-style paths and page slugs", () => {
    const u = urlsFor("en-US");
    expect([u.category("a"), u.product("b"), u.page(u.pages.about), u.search("tv"), u.cart, u.checkout, u.thankYou("o1"), u.account, u.wishlist, u.pickupPointsApi]).toEqual([
      "/collections/a", "/products/b", "/pages/about", "/search?q=tv", "/cart", "/checkout", "/thank-you/o1", "/account", "/wishlist", "/api/pickup-points",
    ]);
    expect(Object.values(u.pages)).toEqual(["about", "contact", "shipping-returns", "terms", "privacy", "accessibility"]);
  });

  it("every language declares the same routes with the same params (route files are shared)", () => {
    const params = (p: string) => [...p.matchAll(/:(\w+)/g)].map((m) => m[1]);
    const [first, ...rest] = Object.values(pathTables);
    const ref = first!;
    for (const t of rest) {
      expect(Object.keys(t.routes)).toEqual(Object.keys(ref.routes));
      for (const k of Object.keys(ref.routes) as (keyof typeof ref.routes)[]) expect(params(t.routes[k]), k).toEqual(params(ref.routes[k]));
      expect(Object.keys(t.pages)).toEqual(Object.keys(ref.pages));
    }
    expect(() => fillPath("produkt/:slug")).toThrow(/slug/);
  });

  it("renders header, footer and consent links with English paths for en-US", () => {
    const html = renderLayout("en-US");
    for (const href of ["/pages/shipping-returns", "/pages/contact", "/pages/about", "/pages/terms", "/pages/privacy", "/pages/accessibility", "/collections/headphones", "/wishlist", "/search?sort=price-asc"]) expect(html).toContain(`href="${href}"`);
    expect(html).not.toMatch(/href="\/(kategoria|produkt|strona|szukaj|koszyk|zamowienie|konto|ulubione)\b/);
  });

  it("renders Polish paths for pl-PL (unchanged)", () => {
    const html = renderLayout("pl-PL");
    for (const href of ["/strona/dostawa-i-zwroty", "/strona/kontakt", "/strona/o-nas", "/strona/regulamin", "/strona/polityka-prywatnosci", "/kategoria/headphones", "/ulubione", "/szukaj?sort=price-asc"]) expect(html).toContain(`href="${href}"`);
    expect(html).not.toMatch(/href="\/(collections|products|pages)\//);
  });
});

describe("US showcase presets: English home on the English mock catalogue", () => {
  it.each(Object.entries(SHOWCASE))("%s: home and header links resolve against en paths and the en catalogue", async (id, catalogId) => {
    const preset = getPreset(id, "en-US");
    expect(preset.home).not.toBe(presets[id]!.home);
    expect(JSON.stringify(preset.home)).not.toMatch(POLISH);
    const catalog = mockCatalogFor(catalogId, "en-US");
    expect(catalog).not.toBe(mockCatalogs[catalogId]);
    for (const href of hrefsOf(preset.home, preset.headerLinks)) {
      const m = matchRoute("en-US", href);
      expect(m, href).not.toBeNull();
      if (m!.route === "product") expect(catalog.products.some((p) => p.slug === m!.params.slug), href).toBe(true);
      if (m!.route === "category") expect(catalog.categories.some((c) => c.slug === m!.params.slug), href).toBe(true);
      if (m!.route === "page") expect(catalog.pages.some((p) => p.slug === m!.params.slug), href).toBe(true);
    }
    const sections = await resolveHome(preset.home, createMockClient(catalogId, "en-US"));
    for (const [i, s] of sections.entries()) {
      const cfg = preset.home[i]!;
      if (s.type === "category-tiles" && cfg.type === "category-tiles") expect(s.resolved.map((c) => c.slug)).toEqual(cfg.categories);
      if (s.type === "product-carousel" && cfg.type === "product-carousel" && cfg.source.ids) expect(s.products.map((p) => p.id)).toEqual(cfg.source.ids);
      if (s.type === "product-carousel") expect(s.products.length).toBeGreaterThan(0);
    }
  });

  it.each(Object.entries(SHOWCASE))("%s: the en catalogue is English, in USD, with English standard pages", (_id, catalogId) => {
    const c = mockCatalogFor(catalogId, "en-US");
    expect(c.currency).toBe("USD");
    expect(c.products.every((p) => p.variants.every((v) => v.price.currency === "USD"))).toBe(true);
    expect(JSON.stringify({ ...c, products: c.products.map((p) => ({ ...p, images: [] })), categories: c.categories.map((x) => ({ ...x, image: null })), posts: [] })).not.toMatch(POLISH);
    // The accessibility statement is built into the template (AccessibilityPage), not platform content.
    const { accessibility: _builtIn, ...pages } = urlsFor("en-US").pages;
    for (const slug of Object.values(pages)) expect(c.pages.some((p) => p.slug === slug), slug).toBe(true);
  });

  it("en catalogue facets, payment methods and gallery alts are English", async () => {
    const client = createMockClient("electronics", "en-US");
    const facets = await client.getFacets({});
    expect(facets.find((f) => f.code === "availability")?.values[0]?.label).toBe("In stock");
    expect(JSON.stringify(facets)).not.toMatch(POLISH);
    expect((await client.getPaymentMethods()).map((m) => m.id)).toEqual(["card", "paypal"]);
    const first = (await client.listProducts({ pageSize: 50 })).items.find((p) => p.name.startsWith("Arcwave Quiet"))!;
    expect(first.subtitle).toBe("Arcwave");
    expect((await client.getProduct(first.slug))!.images[1]!.alt).toMatch(/— view 2$/);
  });

  it("Polish shops keep the Polish home and catalogue", () => {
    for (const id of Object.keys(presets)) expect(getPreset(id, "pl-PL").home).toBe(presets[id]!.home);
    for (const id of Object.keys(mockCatalogs) as MockCatalogId[]) {
      expect(mockCatalogFor(id, "pl-PL")).toBe(mockCatalogs[id]);
      expect(mockCatalogFor(id)).toBe(mockCatalogs[id]);
    }
  });
});
