import { data } from "react-router";
import { ProductDetailPage, breadcrumbJsonLd, productJsonLd } from "@ecomm/template-atelier";
import type { Route } from "./+types/product";
import { commerce } from "../lib/commerce.server";
import { shopConfig } from "../lib/shop.config";

export async function loader({ params }: Route.LoaderArgs) {
  const product = await commerce.getProduct(params.slug);
  if (!product) throw data(null, { status: 404 });
  const categories = await commerce.listCategories();
  const category = categories.find((c) => product.categoryIds.includes(c.id)) ?? null;
  const related = await commerce.getProductsByIds(product.relatedIds);
  return { product, category, related };
}

export function meta({ data: d }: Route.MetaArgs) {
  if (!d) return [];
  const url = `${shopConfig.origin}/produkt/${d.product.slug}`;
  const crumbs = [{ label: "Start", href: "/" }, ...(d.category ? [{ label: d.category.name, href: `/kategoria/${d.category.slug}` }] : []), { label: d.product.name }];
  return [
    { title: `${d.product.name} — ${shopConfig.name}` },
    { name: "description", content: d.product.summary },
    { tagName: "link", rel: "canonical", href: url },
    { "script:ld+json": productJsonLd(d.product, url) },
    { "script:ld+json": breadcrumbJsonLd(crumbs, shopConfig.origin) },
  ];
}

export default function ProductRoute({ loaderData }: Route.ComponentProps) {
  return <ProductDetailPage key={loaderData.product.id} product={loaderData.product} category={loaderData.category} related={loaderData.related} />;
}
