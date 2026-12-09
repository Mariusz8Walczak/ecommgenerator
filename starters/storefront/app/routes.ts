import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("kategoria/:slug", "routes/category.tsx", { id: "category" }),
  route("szukaj", "routes/category.tsx", { id: "search" }),
  route("produkt/:slug", "routes/product.tsx"),
  route("koszyk", "routes/cart.tsx"),
  route("zamowienie", "routes/checkout.tsx"),
  route("dziekujemy/:orderId", "routes/thanks.tsx"),
  route("strona/:slug", "routes/page.tsx"),
  route("api/cart", "routes/api.cart.ts"),
  route("api/paczkomaty", "routes/api.pickup-points.ts"),
  route("*", "routes/not-found.tsx"),
] satisfies RouteConfig;
