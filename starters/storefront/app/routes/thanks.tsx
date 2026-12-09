import { ThankYouPage } from "@ecomm/template-atelier";
import type { Route } from "./+types/thanks";
import { t } from "../lib/i18n";

export function meta() {
  return [{ title: t("checkout.thanks") }, { name: "robots", content: "noindex" }];
}

export default function Thanks({ params }: Route.ComponentProps) {
  return <ThankYouPage orderId={params.orderId} />;
}
