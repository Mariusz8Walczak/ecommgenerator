import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import type { ReactNode } from "react";
import type { Capabilities } from "@ecomm/storefront-kit";
import { createFurnitureMockClient } from "@ecomm/storefront-kit/mock";
import { CartPage, Layout, ProductDetailPage, StorefrontProvider, ThankYouPage, createTranslator, getPreset, presets, type LinkComponent } from "./index.js";
import { en } from "./i18n/en.js";
import { pl } from "./i18n/pl.js";

const Link: LinkComponent = ({ to, children, ...rest }) => <a href={to} {...rest}>{children}</a>;
const POLISH = /[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/;

/** Mock catalogue data is priced in PLN; the US shops price in USD. */
const usd = <T,>(v: T): T => JSON.parse(JSON.stringify(v).replaceAll('"PLN"', '"USD"')) as T;

async function render(node: ReactNode, opts: { locale?: string; capabilities?: Partial<Capabilities>; withCart?: boolean } = {}) {
  const client = createFurnitureMockClient();
  const locale = opts.locale ?? "en-US";
  const variant = (await client.listProducts({ pageSize: 50 })).items.find((p) => p.quickAddVariantId)!.quickAddVariantId!;
  const cart = opts.withCart ? { ...usd(await client.addToCart(undefined, variant, 1)), checkoutUrl: "https://shop.example/cart/c/abc" } : null;
  const preset = getPreset("circuit-spec", locale);
  return renderToString(
    <StorefrontProvider
      locale={locale}
      currency="USD"
      messages={preset.messages}
      productUsps={preset.productUsps}
      capabilities={{ ...client.capabilities, ...opts.capabilities }}
      shop={{ name: "Test" }}
      categories={[]}
      cart={cart}
      cartBusy={false}
      cartActions={{ add: async () => {}, update: async () => {}, remove: async () => {}, applyCoupon: async () => {} }}
      cartDrawerOpen={false}
      setCartDrawerOpen={() => {}}
      Link={Link}
    >
      {node}
    </StorefrontProvider>,
  );
}

describe("atelier i18n: English (en-US showcase shops)", () => {
  it("en and pl catalogues have the same keys", () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(pl).sort());
    for (const [k, v] of Object.entries(en)) expect(v, k).not.toMatch(POLISH);
  });

  it("selects the catalogue by the locale's language: en-* -> English, anything else -> Polish", () => {
    expect(createTranslator("en-US")("cart.taxAtCheckout")).toBe("Taxes calculated at checkout");
    expect(createTranslator("en-GB")("cart.checkout")).toBe("Check out");
    expect(createTranslator("pl-PL")("cart.checkout")).toBe("Przejdź do zamówienia");
    expect(createTranslator("de-DE")("cart.checkout")).toBe("Przejdź do zamówienia");
    expect(createTranslator("en-US")("listing.searchResults", { q: "tv" })).toBe("Results for “tv”");
  });

  it("presets: Polish shops get the preset as authored, English shops its English copy or none", () => {
    for (const id of Object.keys(presets)) expect(getPreset(id, "pl-PL")).toBe(getPreset(id));
    const circuit = getPreset("circuit-spec", "en-US");
    expect(circuit.messages["product.specs"]).toBe("Specifications");
    expect(circuit.productUsps.map((u) => u.text)).toContain("Ships within 24 hours");
    for (const id of ["circuit-spec", "harvest-fresh", "lumen-editorial"]) {
      const p = getPreset(id, "en-US");
      expect(JSON.stringify([p.messages, p.productUsps, p.headerLinks]), id).not.toMatch(POLISH);
    }
    const fallback = getPreset("hearth-classic", "en-US");
    expect([fallback.messages, fallback.productUsps, fallback.headerLinks]).toEqual([{}, [], []]);
  });

  it("cart page (hosted checkout, net USD prices) is in English", async () => {
    const html = await render(<CartPage />, { withCart: true, capabilities: { checkout: "hosted", pricesIncludeTax: false } });
    expect(html).toContain("Taxes calculated at checkout");
    expect(html).toContain("You&#x27;ll choose shipping and payment on our secure checkout page.");
    expect(html).toContain(">Check out</a>");
    expect(html).toContain("Subtotal");
    expect(html).toMatch(/\$\d[\d,]*\.\d{2}/);
    expect(html).not.toMatch(POLISH);
    expect(html).not.toContain("zł");
  });

  it("layout (header, footer, skip link) and product page are in English", async () => {
    const client = createFurnitureMockClient();
    const product = usd((await client.getProduct("stol-pien-okragly"))!);
    const html = await render(<Layout><ProductDetailPage product={{ ...product, name: "Round Table", summary: "Solid oak." }} category={null} related={[]} /></Layout>);
    expect(html).toContain("Skip to content");
    expect(html).toContain("Shipping &amp; returns");
    expect(html).toContain("About us");
    expect(html).toContain("Add to cart");
    expect(html).toContain("Lowest price in the 30 days before the discount");
    expect(html).toContain("Ships within 24 hours");
    expect(html).toContain("Orders placed by 2 p.m. ship the same business day.");
    expect(html).toMatch(/\$\d[\d,]*\.\d{2}/);
  });

  it("thank-you page for hosted checkout", async () => {
    const html = await render(<ThankYouPage orderId="1001" />, { capabilities: { checkout: "hosted" } });
    expect(html).toContain("Thank you for your order");
    expect(html).toContain("We&#x27;ve emailed you a confirmation with your order number.");
  });

  it("Polish shops keep the Polish texts moved out of components", async () => {
    const html = await render(<Layout><p>x</p></Layout>, { locale: "pl-PL" });
    expect(html).toContain("Przejdź do treści");
    expect(html).toContain("Dostawa i zwroty");
    expect(html).toContain("O nas");
    expect(html).toContain("Kontakt");
  });
});
