import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import type { ReactNode } from "react";
import { createFurnitureMockClient, createMockClient } from "@ecomm/storefront-kit/mock";
import {
  CategoryPage,
  HomePage,
  ProductDetailPage,
  StorefrontProvider,
  getPreset,
  resolveHome,
  toggleFilter,
  presets,
  type LinkComponent,
} from "./index.js";
import type { MockCatalogId } from "@ecomm/storefront-kit/mock";

const Link: LinkComponent = ({ to, children, ...rest }) => <a href={to} {...rest}>{children}</a>;

async function wrap(children: ReactNode) {
  const client = createFurnitureMockClient();
  return (
    <StorefrontProvider
      locale="pl-PL"
      currency="PLN"
      capabilities={client.capabilities}
      shop={{ name: "Test" }}
      categories={await client.listCategories()}
      cart={null}
      cartBusy={false}
      cartActions={{ add: async () => {}, update: async () => {}, remove: async () => {}, applyCoupon: async () => {} }}
      cartDrawerOpen={false}
      setCartDrawerOpen={() => {}}
      Link={Link}
    >
      {children}
    </StorefrontProvider>
  );
}

describe("atelier / hearth-classic", () => {
  it("home renders every section and is byte-identical across runs (determinism)", async () => {
    const render = async () => {
      const client = createFurnitureMockClient();
      const sections = await resolveHome(getPreset("hearth-classic").home, client);
      return renderToString(await wrap(<HomePage sections={sections} />));
    };
    const a = await render();
    const b = await render();
    expect(a).toBe(b);
    expect(a).toContain("Robione powoli. Na lata.");
    expect(a).toContain("Bestsellery pracowni");
    expect(a.match(/<h1/g)?.length).toBe(1);
  });

  it("product page shows Omnibus lowest price for discounted products", async () => {
    const client = createFurnitureMockClient();
    const product = (await client.getProduct("stol-pien-okragly"))!;
    const html = renderToString(await wrap(<ProductDetailPage product={product} category={null} related={[]} />));
    expect(html).toContain("Najniższa cena z 30 dni przed obniżką");
  });

  it("category page lists products and facet links", async () => {
    const client = createFurnitureMockClient();
    const query = { category: "stoly" };
    const [page, facets] = await Promise.all([client.listProducts(query), client.getFacets(query)]);
    const state = { filters: {}, sort: "featured" as const, page: 1 };
    const html = renderToString(
      await wrap(<CategoryPage category={null} title="Stoły" page={page} facets={facets} state={state} hrefFor={(n) => `/x?${JSON.stringify(n.filters ?? {})}`} />),
    );
    expect(html).toContain("Stół Kora rozkładany");
    expect(html).toContain("Dąb naturalny");
  });

  it("hides wishlist when the platform lacks the capability (FR-011-03)", async () => {
    const client = createFurnitureMockClient();
    const page = await client.listProducts({});
    const el = await wrap(<CategoryPage category={null} title="x" page={page} facets={[]} state={{ filters: {}, sort: "featured", page: 1 }} hrefFor={() => "/"} />);
    const withWishlist = renderToString(el);
    const noWishlist = renderToString(
      <StorefrontProvider {...(el.props as object as Parameters<typeof StorefrontProvider>[0])} capabilities={{ ...client.capabilities, wishlist: false }} />,
    );
    expect(withWishlist).toContain("Ulubione");
    expect(noWishlist).not.toContain("Ulubione:");
  });

  it("toggleFilter keeps values sorted and drops empty facets", () => {
    expect(toggleFilter({}, "drewno", "orzech")).toEqual({ drewno: ["orzech"] });
    expect(toggleFilter({ drewno: ["orzech"] }, "drewno", "dab")).toEqual({ drewno: ["dab", "orzech"] });
    expect(toggleFilter({ drewno: ["dab"] }, "drewno", "dab")).toEqual({});
  });
});

describe("atelier / press-juice", () => {
  it("home renders deterministically with juice sections", async () => {
    const render = async () => {
      const client = createMockClient("juice");
      const sections = await resolveHome(getPreset("press-juice").home, client);
      return renderToString(await wrap(<HomePage sections={sections} />));
    };
    const a = await render();
    expect(a).toBe(await render());
    expect(a).toContain("Sok, który pachnie sadem.");
    expect(a).toContain("Jabłko Szara Reneta");
  });

  it("product page shows food information and bottle deposit before purchase (C16)", async () => {
    const client = createMockClient("juice");
    const product = (await client.getProduct("jablko-szara-reneta"))!;
    const html = renderToString(await wrap(<ProductDetailPage product={product} category={null} related={[]} />));
    expect(html).toContain("Skład i wartości odżywcze");
    expect(html).toContain("Wartość odżywcza w 100 ml");
    expect(html).toContain("kaucja");
  });

  it("every preset references an existing home section type and has industry copy", () => {
    for (const id of Object.keys(presets)) {
      const p = getPreset(id);
      expect(p.home.length).toBeGreaterThan(5);
      expect(p.productUsps.length).toBeGreaterThan(0);
      expect(p.messages["product.shippingBody"]).toBeTruthy();
    }
  });
});

/** Which demo catalogue backs each preset (mirrors starters/storefront demoShops). */
const catalogFor: Record<string, MockCatalogId> = {
  "circuit-spec": "electronics",
  "harvest-fresh": "grocery",
  "hearth-classic": "furniture",
  "lumen-editorial": "jewellery",
  "press-juice": "juice",
  "press-soda": "soda",
  "remedy-herbal": "herbal",
  "thread-campaign": "fashion",
};

describe("atelier / all presets", () => {
  it("every preset has a demo catalogue", () => {
    expect(Object.keys(presets).sort()).toEqual(Object.keys(catalogFor).sort());
  });

  for (const id of Object.keys(catalogFor)) {
    it(`${id}: home resolves against its catalogue with no missing products or categories`, async () => {
      const client = createMockClient(catalogFor[id]!);
      const preset = getPreset(id);
      const categories = await client.listCategories();
      const slugs = new Set(categories.map((c) => c.slug));
      for (const s of preset.home) {
        if (s.type === "category-tiles") for (const c of s.categories) expect(slugs, `${id}: category ${c}`).toContain(c);
        if (s.type === "product-carousel" && s.source.ids) {
          const found = await client.getProductsByIds(s.source.ids);
          expect(found.length, `${id}: carousel ${s.title}`).toBe(s.source.ids.length);
        }
        if (s.type === "lookbook") {
          const found = await client.getProductsByIds(s.hotspots.map((h) => h.productId));
          expect(found.length).toBe(s.hotspots.length);
        }
      }
      const render = async () => renderToString(await wrap(<HomePage sections={await resolveHome(preset.home, createMockClient(catalogFor[id]!))} />));
      const html = await render();
      expect(html).toBe(await render());
      expect(html.match(/<h1/g)?.length).toBe(1);
    });
  }

  it("grocery cards show unit price and quick add; PDP shows price per kg", async () => {
    const client = createMockClient("grocery");
    const query = { category: "warzywa" };
    const [page, facets] = await Promise.all([client.listProducts(query), client.getFacets(query)]);
    const tomato = page.items.find((p) => p.id === "g01")!;
    expect(tomato.unitPrice?.price.amount).toBe(1780);
    expect(tomato.quickAddVariantId).toBe("g01-v1");
    const state = { filters: {}, sort: "featured" as const, page: 1 };
    const html = renderToString(
      await wrap(<CategoryPage category={await client.getCategory("warzywa")} title="Warzywa" page={page} facets={facets} state={state} cardVariant="compact" hrefFor={() => "#"} />),
    );
    expect(html).toMatch(/17,80\szł \/ kg/);
    expect(html).toContain("Do koszyka");
  });

  it("attribute facets (brand, material) filter the listing", async () => {
    const client = createMockClient("fashion");
    const facets = await client.getFacets({});
    expect(facets.map((f) => f.code)).toContain("material");
    const linen = await client.listProducts({ filters: { material: ["len"] } });
    expect(linen.items.map((p) => p.id).sort()).toEqual(["f01", "f05"]);
  });
});
