import { useCallback, useMemo, useState } from "react";
import { Link, Links, Meta, Outlet, Scripts, ScrollRestoration, isRouteErrorResponse, useFetcher, useRouteLoaderData, type LinkProps } from "react-router";
import { StorefrontProvider, NotFoundPage, Layout as ShopLayout, type CartActions, type LinkComponent } from "@ecomm/template-atelier";
import "@ecomm/template-atelier/tokens/base.css";
import "./lib/preset-styles";
import type { Route } from "./+types/root";
import { commerce, getCartId } from "./lib/commerce.server";
import { preset, t } from "./lib/i18n";
import { shopConfig } from "./lib/shop.config";
import { activeCompliance } from "./lib/compliance.config";
import { urls } from "./lib/paths";
import { overrides } from "./overrides/components";

export async function loader({ request }: Route.LoaderArgs) {
  const cartId = await getCartId(request);
  const [categories, cart] = await Promise.all([commerce.listCategories(), cartId ? commerce.getCart(cartId) : Promise.resolve(null)]);
  // FR-014-07: Global Privacy Control header = opt-out of sale/sharing (no advertising tags).
  // This storefront has no account or wishlist routes yet: never link to them (no dead links), whatever the platform offers.
  const capabilities = { ...commerce.capabilities, customerAccounts: false, wishlist: false };
  return { categories, cart, capabilities, gpc: request.headers.get("Sec-GPC") === "1" };
}

const RouterLink: LinkComponent = ({ to, ...rest }) => <Link to={to} prefetch="intent" {...(rest as Omit<LinkProps, "to">)} />;

function Document({ children }: { children: React.ReactNode }) {
  return (
    <html lang={shopConfig.locale.split("-")[0]} data-preset={shopConfig.preset}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        {/* Neutral default favicon (no /favicon.ico request -> no 404 in the console); a shop replaces it with its logo. */}
        <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%23222'/%3E%3C/svg%3E" />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}
export { Document as Layout };

/** Error pages (404 and others rendered by ErrorBoundary) still get a page title (WCAG 2.4.2). */
export function meta({ error }: Route.MetaArgs) {
  if (!error) return [];
  const is404 = isRouteErrorResponse(error) && error.status === 404;
  return [{ title: `${is404 ? t("common.notFound") : t("common.error")} — ${shopConfig.name}` }];
}

function Providers({ children }: { children: React.ReactNode }) {
  const data = useRouteLoaderData<typeof loader>("root");
  const fetcher = useFetcher();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const submit = useCallback(
    (payload: Record<string, string | number>) => fetcher.submit(payload, { method: "post", action: urls.cartApi, encType: "application/json" }),
    [fetcher],
  );
  const cartActions = useMemo<CartActions>(
    () => ({
      add: (variantId, quantity) => submit({ intent: "add", variantId, quantity }),
      update: (lineId, quantity) => submit({ intent: "update", lineId, quantity }),
      remove: (lineId) => submit({ intent: "remove", lineId }),
      applyCoupon: (code) => submit({ intent: "coupon", code }),
      addMany: (lines) => submit({ intent: "add-many", lines: JSON.stringify(lines) }),
    }),
    [submit],
  );
  const cfg = shopConfig;
  const shop = useMemo(
    () => ({ name: cfg.name, tagline: cfg.tagline, announcement: cfg.announcement, contactEmail: cfg.contactEmail, contactPhone: cfg.contactPhone }),
    [cfg],
  );
  if (!data) return <>{children}</>;
  return (
    <StorefrontProvider
      locale={cfg.locale}
      currency={cfg.currency}
      messages={preset.messages}
      productUsps={preset.productUsps}
      capabilities={data.capabilities}
      shop={shop}
      categories={data.categories}
      cart={data.cart}
      cartBusy={fetcher.state !== "idle"}
      cartActions={cartActions}
      cartDrawerOpen={drawerOpen}
      setCartDrawerOpen={setDrawerOpen}
      Link={RouterLink}
      urls={urls}
      overrides={overrides}
      compliance={activeCompliance}
      gpc={data.gpc}
    >
      {children}
    </StorefrontProvider>
  );
}

export default function App() {
  return (
    <Providers>
      <ShopLayout header={{ variant: preset.headerVariant, links: preset.headerLinks }}>
        <Outlet />
      </ShopLayout>
    </Providers>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const is404 = isRouteErrorResponse(error) && error.status === 404;
  return (
    <Providers>
      <ShopLayout>
        {is404 ? <NotFoundPage /> : <div style={{ padding: "4rem 1rem", textAlign: "center" }}><h1>{t("common.error")}</h1><p>{t("common.errorRetry")}</p></div>}
      </ShopLayout>
    </Providers>
  );
}
