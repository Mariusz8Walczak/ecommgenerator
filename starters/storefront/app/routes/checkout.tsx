import { data, redirect, useFetcher } from "react-router";
import { CheckoutPage } from "@ecomm/template-atelier";
import type { CheckoutInput, PickupPoint } from "@ecomm/storefront-kit";
import type { Route } from "./+types/checkout";
import { cartCookie, commerce, getCartId } from "../lib/commerce.server";
import { shopConfig } from "../lib/shop.config";

export function meta() {
  return [{ title: `Zamówienie — ${shopConfig.name}` }, { name: "robots", content: "noindex" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const cartId = await getCartId(request);
  if (!cartId) return { shippingMethods: [], paymentMethods: [] };
  const [shippingMethods, paymentMethods] = await Promise.all([commerce.getShippingMethods(cartId), commerce.getPaymentMethods(cartId)]);
  return { shippingMethods, paymentMethods };
}

type Body = { intent: "shipping"; methodId: string } | { intent: "place"; input: CheckoutInput };

export async function action({ request }: Route.ActionArgs) {
  const cartId = await getCartId(request);
  if (!cartId) return data({ error: "Koszyk wygasł. Dodaj produkty ponownie." }, { status: 400 });
  const body = (await request.json()) as Body;
  if (body.intent === "shipping") {
    await commerce.setShipping(cartId, body.methodId);
    return { error: null };
  }
  try {
    const result = await commerce.startCheckout(cartId, body.input);
    if (result.kind === "redirect") return redirect(result.url, { headers: { "Set-Cookie": await cartCookie.serialize("", { maxAge: 0 }) } });
    return redirect(`/dziekujemy/${result.orderId}`, { headers: { "Set-Cookie": await cartCookie.serialize("", { maxAge: 0 }) } });
  } catch (e) {
    return data({ error: e instanceof Error ? e.message : "Nie udało się złożyć zamówienia." }, { status: 400 });
  }
}

async function searchPickupPoints(methodId: string, text: string): Promise<PickupPoint[]> {
  const res = await fetch(`/api/paczkomaty?${new URLSearchParams({ method: methodId, q: text })}`);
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
