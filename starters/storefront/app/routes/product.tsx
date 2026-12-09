import { data } from "react-router";
import { ProductDetailPage, breadcrumbJsonLd, productJsonLd } from "@ecomm/template-atelier";
import type { Route } from "./+types/product";
import { commerce, getCartId } from "../lib/commerce.server";
import { productRecommendations } from "../lib/recommendations.server";
import { t } from "../lib/i18n";
import { shopConfig } from "../lib/shop.config";
import { urls } from "../lib/paths";

export async function loader({ params, request }: Route.LoaderArgs) {
  const product = await commerce.getProduct(params.slug);
  if (!product) throw data(null, { status: 404 });
  const categories = await commerce.listCategories();
  const category = categories.find((c) => product.categoryIds.includes(c.id)) ?? null;
  // PRD-013: source-labelled widgets, streamed (not awaited); the legacy "related" grid only without the capability
  const recommendations = commerce.capabilities.recommendations ? productRecommendations(product.id, await getCartId(request)) : undefined;
  const related = recommendations ? [] : await commerce.getProductsByIds(product.relatedIds);
  return { product, category, related, recommendations };
}

export function meta({ data: d }: Route.MetaArgs) {
  if (!d) return [];
  const url = `${shopConfig.origin}${urls.product(d.product.slug)}`;
  const crumbs = [{ label: t("nav.home"), href: urls.home }, ...(d.category ? [{ label: d.category.name, href: urls.category(d.category.slug) }] : []), { label: d.product.name }];
  return [
    { title: `${d.product.name} — ${shopConfig.name}` },
    { name: "description", content: d.product.summary },
    { tagName: "link", rel: "canonical", href: url },
    { "script:ld+json": productJsonLd(d.product, url) },
    { "script:ld+json": breadcrumbJsonLd(crumbs, shopConfig.origin) },
  ];
}

export default function ProductRoute({ loaderData }: Route.ComponentProps) {
  return <ProductDetailPage key={loaderData.product.id} product={loaderData.product} category={loaderData.category} related={loaderData.related} recommendations={loaderData.recommendations} />;
}
