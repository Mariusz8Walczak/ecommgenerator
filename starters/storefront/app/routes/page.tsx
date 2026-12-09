import { data } from "react-router";
import { AccessibilityPage, ContentPage } from "@ecomm/template-atelier";
import type { Route } from "./+types/page";
import { commerce } from "../lib/commerce.server";
import { t } from "../lib/i18n";
import { shopConfig } from "../lib/shop.config";
import { urls } from "../lib/paths";

export async function loader({ params }: Route.LoaderArgs) {
  const page = await commerce.getPage(params.slug);
  // Accessibility statement (FR-015-16): built into the template; a platform page with the same slug wins.
  if (!page && params.slug === urls.pages.accessibility) return { page: null, accessibility: true as const };
  if (!page) throw data(null, { status: 404 });
  return { page, accessibility: false as const };
}

export function meta({ data: d }: Route.MetaArgs) {
  if (!d) return [];
  return [{ title: `${d.page ? d.page.title : t("a11y.title")} — ${shopConfig.name}` }];
}

export default function PageRoute({ loaderData }: Route.ComponentProps) {
  return loaderData.page ? <ContentPage page={loaderData.page} /> : <AccessibilityPage />;
}
