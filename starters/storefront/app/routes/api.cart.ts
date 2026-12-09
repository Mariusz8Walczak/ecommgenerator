import { data } from "react-router";
import type { Route } from "./+types/api.cart";
import { cartCookie, commerce, getCartId } from "../lib/commerce.server";

type Payload =
  | { intent: "add"; variantId: string; quantity: number }
  | { intent: "update"; lineId: string; quantity: number }
  | { intent: "remove"; lineId: string }
  | { intent: "coupon"; code: string }
  | { intent: "add-many"; lines: string };

export async function action({ request }: Route.ActionArgs) {
  const body = (await request.json()) as Payload;
  const cartId = await getCartId(request);
  let cart;
  switch (body.intent) {
    case "add":
      cart = await commerce.addToCart(cartId, body.variantId, Math.max(1, Number(body.quantity) || 1));
      break;
    case "update":
      if (!cartId) throw data({ error: "no cart" }, { status: 400 });
      cart = await commerce.updateLine(cartId, body.lineId, Number(body.quantity));
      break;
    case "remove":
      if (!cartId) throw data({ error: "no cart" }, { status: 400 });
      cart = await commerce.removeLine(cartId, body.lineId);
      break;
    case "add-many": {
      // "Frequently bought together" (FR-013-06): one request; one platform call when the client supports it
      const parsed = JSON.parse(String(body.lines)) as { variantId?: unknown; quantity?: unknown }[];
      const lines = (Array.isArray(parsed) ? parsed : [])
        .filter((l) => typeof l.variantId === "string" && l.variantId !== "")
        .slice(0, 10)
        .map((l) => ({ variantId: l.variantId as string, quantity: Math.max(1, Number(l.quantity) || 1) }));
      if (lines.length === 0) throw data({ error: "no lines" }, { status: 400 });
      if (commerce.addLinesToCart) cart = await commerce.addLinesToCart(cartId, lines);
      else {
        let id = cartId;
        for (const l of lines) {
          cart = await commerce.addToCart(id, l.variantId, l.quantity);
          id = cart.id;
        }
      }
      if (!cart) throw data({ error: "no lines" }, { status: 400 });
      break;
    }
    case "coupon":
      if (!cartId) throw data({ error: "no cart" }, { status: 400 });
      cart = await commerce.applyCoupon(cartId, body.code);
      break;
    default:
      throw data({ error: "unknown intent" }, { status: 400 });
  }
  return data({ ok: true, itemCount: cart.itemCount }, { headers: { "Set-Cookie": await cartCookie.serialize(cart.id) } });
}
