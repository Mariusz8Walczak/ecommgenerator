import { data, redirect, useFetcher } from "react-router";
import { CheckoutPage } from "@ecomm/template-atelier";
import type { CheckoutInput, PickupPoint } from "@ecomm/storefront-kit";
import type { Route } from "./+types/checkout";
import { cartCookie, commerce, getCartId } from "../lib/commerce.server";
import { t } from "../lib/i18n";
import { shopConfig } from "../lib/shop.config";
import { urls } from "../lib/paths";

export function meta() {
  return [{ title: `${t("checkout.title")} — ${shopConfig.name}` }, { name: "robots", content: "noindex" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const cartId = await getCartId(request);
  if (commerce.capabilities.checkout === "hosted") {
    // Hosted checkout (Shopify): shipping, payment and the order happen on the platform. The cart page links there
    // directly (cart.checkoutUrl); this covers direct visits and old links. The cart cookie stays: the shopper may come
    // back, and a finished checkout makes the platform cart unreachable (getCart -> empty) anyway.
    if (!cartId) throw redirect(urls.cart);
    try {
      const result = await commerce.startCheckout(cartId, hostedCheckoutInput());
      if (result.kind === "redirect") throw redirect(result.url);
    } catch (e) {
      if (e instanceof Response) throw e;
    }
    throw redirect(urls.cart); // empty or expired cart
  }
  if (!cartId) return { shippingMethods: [], paymentMethods: [] };
  const [shippingMethods, paymentMethods] = await Promise.all([commerce.getShippingMethods(cartId), commerce.getPaymentMethods(cartId)]);
  return { shippingMethods, paymentMethods };
}

/** Hosted checkout collects contact, address, shipping and payment itself: we send only the market country. */
function hostedCheckoutInput(): CheckoutInput {
  return {
    email: "", firstName: "", lastName: "", phone: "",
    address: { street: "", postcode: "", city: "", country: "" },
    shippingMethodId: "", paymentMethodId: "",
    consents: { terms: false, marketing: false },
  };
}

type Body = { intent: "shipping"; methodId: string } | { intent: "place"; input: CheckoutInput };

export async function action({ request }: Route.ActionArgs) {
  const cartId = await getCartId(request);
  if (!cartId) return data({ error: t("checkout.cartExpired") }, { status: 400 });
  const body = (await request.json()) as Body;
  if (body.intent === "shipping") {
    await commerce.setShipping(cartId, body.methodId);
    return { error: null };
  }
  try {
    const result = await commerce.startCheckout(cartId, body.input);
    if (result.kind === "redirect") return redirect(result.url, { headers: { "Set-Cookie": await cartCookie.serialize("", { maxAge: 0 }) } });
    return redirect(urls.thankYou(result.orderId), { headers: { "Set-Cookie": await cartCookie.serialize("", { maxAge: 0 }) } });
  } catch (e) {
    return data({ error: e instanceof Error ? e.message : t("checkout.orderFailed") }, { status: 400 });
  }
}

async function searchPickupPoints(methodId: string, text: string): Promise<PickupPoint[]> {
  const res = await fetch(`${urls.pickupPointsApi}?${new URLSearchParams({ method: methodId, q: text })}`);
  if (!res.ok) throw new Error(`pickup points ${res.status}`);
  return (await res.json()) as PickupPoint[];
}

export default function CheckoutRoute({ loaderData }: Route.ComponentProps) {
  const fetcher = useFetcher<typeof action>();
  const send = (payload: Body) => fetcher.submit(payload as never, { method: "post", encType: "application/json" });
  return (
    <CheckoutPage
      shippingMethods={loaderData.shippingMethods}
      paymentMethods={loaderData.paymentMethods}
      onSelectShipping={(methodId) => send({ intent: "shipping", methodId })}
      onSubmit={(input) => send({ intent: "place", input })}
      onSearchPickupPoints={searchPickupPoints}
      error={fetcher.data && "error" in fetcher.data ? fetcher.data.error : null}
    />
  );
}
