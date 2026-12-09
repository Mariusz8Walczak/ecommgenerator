import { describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import type { ReactNode } from "react";
import type { Capabilities, RecommendationSource, Recommendations } from "@ecomm/storefront-kit";
import { createMockClient } from "@ecomm/storefront-kit/mock";
import {
  CartPage,
  FrequentlyBoughtTogether,
  ProductDetailPage,
  RECOMMENDATION_LABEL_KEYS,
  RecommendationCarousel,
  RecommendationSlot,
  StorefrontProvider,
  getPreset,
  type CartActions,
  type LinkComponent,
} from "./index.js";
import { en } from "./i18n/en.js";
import { pl } from "./i18n/pl.js";

const Link: LinkComponent = ({ to, children, ...rest }) => <a href={to} {...rest}>{children}</a>;
const noop = async () => {};

function Provider({ children, locale = "en-US", capabilities = {}, cartActions, preset = "circuit-spec" }: { children: ReactNode; locale?: string; capabilities?: Partial<Capabilities>; cartActions?: Partial<CartActions>; preset?: string }) {
  const client = createMockClient("electronics", "en-US");
  const p = getPreset(preset, locale);
  return (
    <StorefrontProvider
      locale={locale}
      currency="USD"
      messages={p.messages}
      capabilities={{ ...client.capabilities, ...capabilities }}
      shop={{ name: "Test" }}
      categories={[]}
      cart={null}
      cartBusy={false}
      cartActions={{ add: noop, update: noop, remove: noop, applyCoupon: noop, ...cartActions }}
      cartDrawerOpen={false}
      setCartDrawerOpen={() => {}}
      Link={Link}
    >
      {children}
    </StorefrontProvider>
  );
}

async function recs(intent: "related" | "complementary", productId = "e01"): Promise<Recommendations> {
  return createMockClient("electronics", "en-US").getRecommendations({ intent, productId });
}

describe("recommendation widgets (PRD-013)", () => {
  it("FR-013-02: the heading follows the source; a related list never says 'Customers also bought'", async () => {
    const related = await recs("related");
    const html = renderToString(<Provider><RecommendationCarousel recommendations={related} /></Provider>);
    expect(html).toContain("You may also like");
    expect(html).not.toContain("Customers also bought");
    expect(html).toContain('data-item-list-id="related"');
    // every source has its own key in both catalogues, and only alsoBought maps to the co-purchase wording
    for (const source of Object.keys(RECOMMENDATION_LABEL_KEYS) as RecommendationSource[]) {
      const key = RECOMMENDATION_LABEL_KEYS[source];
      expect(en[key]).toBeTruthy();
      expect(pl[key]).toBeTruthy();
      if (source !== "alsoBought") expect(en[key]).not.toMatch(/also bought|bought together/i);
    }
    expect(new Set(Object.values(RECOMMENDATION_LABEL_KEYS)).size).toBe(Object.keys(RECOMMENDATION_LABEL_KEYS).length);
  });

  it("presets may reword a source's key only (lumen-editorial: Complete the set), Polish shops get Polish labels", async () => {
    const comp = await recs("complementary", "e06");
    expect(renderToString(<Provider preset="lumen-editorial"><RecommendationCarousel recommendations={comp} /></Provider>)).toContain("Complete the set");
    expect(renderToString(<Provider locale="pl-PL"><RecommendationCarousel recommendations={comp} /></Provider>)).toContain("Pasuje do");
  });

  it("NFR-013-03: scroll buttons with names and aria-controls, no autoplay; hidden without the capability or items", async () => {
    const related = await recs("related");
    const html = renderToString(<Provider><RecommendationCarousel recommendations={related} /></Provider>);
    expect(html).toMatch(/<button[^>]*aria-controls="[^"]+"[^>]*aria-label="Previous products"/);
    expect(html).toMatch(/aria-label="Next products"/);
    expect(html).not.toMatch(/autoplay|setInterval/i);
    expect(renderToString(<Provider capabilities={{ recommendations: false }}><RecommendationCarousel recommendations={related} /></Provider>)).toBe("");
    expect(renderToString(<Provider><RecommendationCarousel recommendations={{ items: [], source: "related" }} /></Provider>)).toBe("");
  });

  it("NFR-013-01: server render of a slot is a reserved-height placeholder without images", async () => {
    const html = renderToString(<Provider><RecommendationSlot load={recs("related")}>{(r) => <RecommendationCarousel recommendations={r} />}</RecommendationSlot></Provider>);
    expect(html).toContain('aria-hidden="true"');
    expect(html).toMatch(/class="[^"]*reserved/);
    expect(html).not.toContain("<img");
    expect(renderToString(<Provider capabilities={{ recommendations: false }}><RecommendationSlot load={recs("related")}>{() => <p>x</p>}</RecommendationSlot></Provider>)).toBe("");
  });

  it("slot mounts the widget near the viewport and hides empty lists", async () => {
    vi.stubGlobal("IntersectionObserver", undefined); // no observer -> mount at once
    const { container } = render(<Provider><RecommendationSlot load={await recs("related")}>{(r) => <RecommendationCarousel recommendations={r} />}</RecommendationSlot></Provider>);
    await act(async () => {});
    expect(container.textContent).toContain("You may also like");
    cleanup();
    const empty = render(<Provider><RecommendationSlot load={Promise.resolve({ items: [], source: "alsoBought" } as Recommendations)}>{(r) => <RecommendationCarousel recommendations={r} />}</RecommendationSlot></Provider>);
    await act(async () => {});
    expect(empty.container.textContent).toBe("");
    cleanup();
    vi.unstubAllGlobals();
  });

  it("FR-013-06: 'Frequently bought together' only for co-purchase data; checked by default, live total, one add call", async () => {
    const client = createMockClient("electronics", "en-US");
    const product = (await client.getProduct((await client.getProductsByIds(["e07"]))[0]!.slug))!; // single-variant charger
    const items = await client.getProductsByIds(["e09", "e12"]); // single-variant hub and webcam
    const alsoBought: Recommendations = { items, source: "alsoBought" };
    expect(renderToString(<Provider><FrequentlyBoughtTogether product={product} recommendations={{ ...alsoBought, source: "related" }} /></Provider>)).toBe("");

    const addMany = vi.fn(async () => {});
    const { container, getByRole } = render(<Provider cartActions={{ addMany }}><FrequentlyBoughtTogether product={product} recommendations={alsoBought} /></Provider>);
    const boxes = [...container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
    expect(boxes).toHaveLength(3);
    expect(boxes.every((b) => b.checked)).toBe(true);
    const live = container.querySelector('[aria-live="polite"]')!;
    expect(live.textContent).toContain("Total for 3 selected: $287.00"); // 69 + 79 + 139
    fireEvent.click(boxes[2]!);
    expect(live.textContent).toContain("Total for 2 selected: $148.00");
    await act(async () => void fireEvent.click(getByRole("button", { name: "Add selected to cart" })));
    expect(addMany).toHaveBeenCalledWith([{ variantId: product.variants[0]!.id, quantity: 1 }, { variantId: items[0]!.quickAddVariantId, quantity: 1 }]);
    expect(live.textContent).toContain("Added to cart");
    cleanup();
  });

  it("product page uses widgets instead of the legacy grid when slots are given; cart page renders its slot", async () => {
    const client = createMockClient("electronics", "en-US");
    const product = (await client.getProduct((await client.getProductsByIds(["e01"]))[0]!.slug))!;
    const related = await client.getProductsByIds(product.relatedIds);
    const legacy = renderToString(<Provider><ProductDetailPage product={product} category={null} related={related} /></Provider>);
    expect(legacy).toContain("Goes well with");
    const withRecs = renderToString(<Provider><ProductDetailPage product={product} category={null} related={related} recommendations={{ related: recs("related"), complementary: recs("complementary") }} /></Provider>);
    expect(withRecs).not.toContain("Goes well with");
    expect(withRecs.match(/class="[^"]*reserved/g)).toHaveLength(2);
    expect(renderToString(<Provider><CartPage recommendations={recs("related")} /></Provider>)).not.toContain("reserved"); // empty cart: no widget
  });
});
