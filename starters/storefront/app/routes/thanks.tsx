import { ThankYouPage } from "@ecomm/template-atelier";
import type { Route } from "./+types/thanks";

export function meta() {
  return [{ title: "Dziękujemy za zamówienie" }, { name: "robots", content: "noindex" }];
}

export default function Thanks({ params }: Route.ComponentProps) {
  return <ThankYouPage orderId={params.orderId} />;
}
