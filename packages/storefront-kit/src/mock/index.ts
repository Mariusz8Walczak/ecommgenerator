import { MockCommerceClient, type MockCatalog } from "./mock-client.js";
import * as furniture from "./fixtures-furniture.js";
import * as juice from "./fixtures-juice.js";
import * as fashion from "./fixtures-fashion.js";
import * as jewellery from "./fixtures-jewellery.js";
import * as electronics from "./fixtures-electronics.js";
import * as grocery from "./fixtures-grocery.js";
import * as soda from "./fixtures-soda.js";
import * as herbal from "./fixtures-herbal.js";

export { MockCommerceClient, toSummary, type MockCatalog } from "./mock-client.js";
export { placeholderImage, type PlaceholderShape } from "./placeholder.js";
export { buildFixtureProduct, slugify, type FixtureSpec } from "./fixture-builder.js";

const PLN = "PLN";

export const furnitureCatalog: MockCatalog = {
  currency: PLN,
  categories: furniture.categories,
  products: furniture.products,
  pages: furniture.pages,
  posts: furniture.posts,
  freeShippingFrom: 50000,
  shippingMethods: [
    { id: "inpost-locker", label: "Paczkomat InPost", price: { amount: 1499, currency: PLN }, requiresPickupPoint: true, etaDays: [1, 2] },
    { id: "courier", label: "Kurier", price: { amount: 1999, currency: PLN }, requiresPickupPoint: false, etaDays: [1, 3] },
    { id: "own-transport", label: "Transport własny z wniesieniem", price: { amount: 14900, currency: PLN }, requiresPickupPoint: false, etaDays: [5, 10] },
    { id: "pickup", label: "Odbiór osobisty w pracowni", price: { amount: 0, currency: PLN }, requiresPickupPoint: false },
  ],
  alwaysPaidShipping: ["own-transport"],
};

/** Cold-pressed juices: chilled goods - no parcel lockers, chilled courier or pickup only. */
export const juiceCatalog: MockCatalog = {
  currency: PLN,
  categories: juice.categories,
  products: juice.products,
  pages: juice.pages,
  posts: juice.posts,
  freeShippingFrom: 15000,
  shippingMethods: [
    { id: "chilled-courier", label: "Kurier chłodniczy (wt., czw.)", price: { amount: 2490, currency: PLN }, requiresPickupPoint: false, etaDays: [1, 2] },
    { id: "pickup", label: "Odbiór w tłoczni", price: { amount: 0, currency: PLN }, requiresPickupPoint: false },
  ],
};

const parcel = (lockerPrice: number, courierPrice: number) => [
  { id: "inpost-locker", label: "Paczkomat InPost", price: { amount: lockerPrice, currency: PLN }, requiresPickupPoint: true, etaDays: [1, 2] as [number, number] },
  { id: "courier", label: "Kurier", price: { amount: courierPrice, currency: PLN }, requiresPickupPoint: false, etaDays: [1, 2] as [number, number] },
];

export const fashionCatalog: MockCatalog = {
  currency: PLN,
  categories: fashion.categories,
  products: fashion.products,
  pages: fashion.pages,
  posts: fashion.posts,
  freeShippingFrom: 30000,
  shippingMethods: parcel(1299, 1699),
};

export const jewelleryCatalog: MockCatalog = {
  currency: PLN,
  categories: jewellery.categories,
  products: jewellery.products,
  pages: jewellery.pages,
  posts: jewellery.posts,
  freeShippingFrom: 20000,
  shippingMethods: [
    { id: "insured-courier", label: "Kurier ubezpieczony", price: { amount: 1999, currency: PLN }, requiresPickupPoint: false, etaDays: [1, 2] },
    { id: "pickup", label: "Odbiór w pracowni", price: { amount: 0, currency: PLN }, requiresPickupPoint: false },
  ],
};

export const electronicsCatalog: MockCatalog = {
  currency: PLN,
  categories: electronics.categories,
  products: electronics.products,
  pages: electronics.pages,
  posts: electronics.posts,
  freeShippingFrom: 9900,
  shippingMethods: parcel(999, 1499),
};

/** Fresh food: own delivery in time windows + pickup, no parcel lockers. */
export const groceryCatalog: MockCatalog = {
  currency: PLN,
  categories: grocery.categories,
  products: grocery.products,
  pages: grocery.pages,
  posts: grocery.posts,
  freeShippingFrom: 20000,
  shippingMethods: [
    { id: "own-delivery", label: "Dowóz w oknie 2-godzinnym", price: { amount: 1490, currency: PLN }, requiresPickupPoint: false, etaDays: [1, 1] },
    { id: "pickup", label: "Odbiór w sklepie przy gospodarstwie", price: { amount: 0, currency: PLN }, requiresPickupPoint: false },
  ],
};

/** Lemonades in glass: lockers allowed (shelf-stable), deposit 0.50 PLN per bottle. */
export const sodaCatalog: MockCatalog = {
  currency: PLN,
  categories: soda.categories,
  products: soda.products,
  pages: soda.pages,
  posts: soda.posts,
  freeShippingFrom: 15000,
  shippingMethods: parcel(1499, 1999),
};

export const herbalCatalog: MockCatalog = {
  currency: PLN,
  categories: herbal.categories,
  products: herbal.products,
  pages: herbal.pages,
  posts: herbal.posts,
  freeShippingFrom: 12000,
  shippingMethods: parcel(1099, 1499),
};

export const mockCatalogs = {
  furniture: furnitureCatalog,
  juice: juiceCatalog,
  fashion: fashionCatalog,
  jewellery: jewelleryCatalog,
  electronics: electronicsCatalog,
  grocery: groceryCatalog,
  soda: sodaCatalog,
  herbal: herbalCatalog,
} as const;
export type MockCatalogId = keyof typeof mockCatalogs;

export function createMockClient(id: MockCatalogId): MockCommerceClient {
  return new MockCommerceClient(mockCatalogs[id]);
}

export function createFurnitureMockClient(): MockCommerceClient {
  return createMockClient("furniture");
}
