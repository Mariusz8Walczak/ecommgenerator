import { data } from "react-router";
import { ContentPage } from "@ecomm/template-atelier";
import type { Route } from "./+types/post";
import { commerce } from "../lib/commerce.server";
import { shopConfig } from "../lib/shop.config";

/** Blog post (page type "blog"): the home page links every post here, so the link is never dead. */
export async function loader({ params }: Route.LoaderArgs) {
  const post = (await commerce.listPosts(100)).find((p) => p.slug === params.slug);
  if (!post) throw data(null, { status: 404 });
  return { page: { slug: post.slug, title: post.title, body: post.excerpt } };
}

export function meta({ data: d }: Route.MetaArgs) {
  return d ? [{ title: `${d.page.title} — ${shopConfig.name}` }] : [];
}

export default function PostRoute({ loaderData }: Route.ComponentProps) {
  return <ContentPage page={loaderData.page} />;
}
