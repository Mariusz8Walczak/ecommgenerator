import { CartPage } from "@ecomm/template-atelier";
import { shopConfig } from "../lib/shop.config";

export function meta() {
  return [{ title: `Koszyk — ${shopConfig.name}` }, { name: "robots", content: "noindex" }];
}

export default function CartRoute() {
  return <CartPage />;
}
