import { HomePage, getPreset, resolveHome } from "@ecomm/template-atelier";
import type { Route } from "./+types/home";
import { commerce } from "../lib/commerce.server";
import { shopConfig } from "../lib/shop.config";

export function meta() {
  return [
    { title: shopConfig.name },
    { name: "description", content: shopConfig.tagline },
    { tagName: "link", rel: "canonical", href: `${shopConfig.origin}/` },
  ];
}

export async function loader() {
  const preset = getPreset(shopConfig.preset);
  return { sections: await resolveHome(preset.home, commerce) };
}

export default function Home({ loaderData }: Route.ComponentProps) {
  return <HomePage sections={loaderData.sections} />;
}
