import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import type { Capabilities, Cart } from "@ecomm/storefront-kit";
import { createFurnitureMockClient } from "@ecomm/storefront-kit/mock";
import { CartPage, StorefrontProvider, ThankYouPage, type LinkComponent } from "./index.js";

const Link: LinkComponent = ({ to, children, ...rest }) => <a href={to} data-router-link="" {...rest}>{children}</a>;

async function render(capabilities: Capabilities, cart: Cart, node = <CartPage />) {
  return renderToString(
    <StorefrontProvider
      locale="pl-PL"
      currency={cart.total.currency}
      capabilities={capabilities}
      shop={{ name: "Test" }}
      categories={[]}
      cart={cart}
      cartBusy={false}
      cartActions={{ add: async () => {}, update: async () => {}, remove: async () => {}, applyCoupon: async () => {} }}
      cartDrawerOpen={true}
      setCartDrawerOpen={() => {}}
      Link={Link}
    >
      {node}
    </StorefrontProvider>,
  );
}

describe("atelier: hosted checkout (Shopify) and net prices", () => {
  it("headless: checkout button goes to our /zamowienie route, no extra notes", async () => {
    const client = createFurnitureMockClient();
    const variant = (await client.listProducts({ pageSize: 50 })).items.find((p) => p.quickAddVariantId)!.quickAddVariantId!;
    const cart = await client.addToCart(undefined, variant, 1);
    const html = await render(client.capabilities, cart);
    expect(html).toMatch(/<a href="\/zamowienie" data-router-link=""[^>]*>Przejdź do zamówienia<\/a>/);
    expect(html).not.toContain("bezpiecznej stronie zamówienia");
    expect(html).not.toContain("Podatek zostanie doliczony");
  });

  it("hosted: plain link straight to cart.checkoutUrl + notes; net prices add the tax note", async () => {
    const client = createFurnitureMockClient();
    const variant = (await client.listProducts({ pageSize: 50 })).items.find((p) => p.quickAddVariantId)!.quickAddVariantId!;
    const cart = { ...(await client.addToCart(undefined, variant, 1)), checkoutUrl: "https://shop.example/cart/c/abc?key=k" };
    const caps: Capabilities = { ...client.capabilities, checkout: "hosted", pricesIncludeTax: false };
    const html = await render(caps, cart);
    expect(html).toContain('<a href="https://shop.example/cart/c/abc?key=k" class=');
    expect(html).not.toContain('href="/zamowienie"');
    expect(html).toContain("Dostawę i płatność wybierzesz na bezpiecznej stronie zamówienia.");
    expect(html).toContain("Podatek zostanie doliczony przy finalizacji zamówienia.");
    // hosted without a checkoutUrl (e.g. hosted capability on a mock cart) falls back to the route
    const { checkoutUrl: _drop, ...noUrl } = cart;
    expect(await render(caps, noUrl)).toContain('href="/zamowienie"');
  });

  it("thank-you page: hosted platforms send their own confirmation", async () => {
    const client = createFurnitureMockClient();
    const cart = await client.getCart();
    expect(await render({ ...client.capabilities, checkout: "hosted" }, cart, <ThankYouPage orderId="1001" />)).toContain("Potwierdzenie z numerem zamówienia wysłaliśmy e-mailem.");
    expect(await render(client.capabilities, cart, <ThankYouPage orderId="1001" />)).toContain("1001");
  });
});
