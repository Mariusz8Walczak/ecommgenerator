import { useEffect, useRef, useState } from "react";
import { useStorefront } from "../context/StorefrontContext.js";

/**
 * One polite live region for the whole storefront (FR-015-08, WCAG 4.1.3): announces "Added to cart" with the new item
 * count whenever the cart grows - from the product page, quick add on a card or anywhere else. Empty on the server and on
 * first render, so SSR output is stable and nothing is announced on page load.
 */
export function CartAnnouncer() {
  const { cart, t } = useStorefront();
  const count = cart?.itemCount ?? 0;
  const previous = useRef<number | null>(null);
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (previous.current !== null && count > previous.current) setMessage(t("a11y.addedToCart", { count }));
    previous.current = count;
  }, [count, t]);
  return (
    <div className="visually-hidden" role="status" aria-live="polite" aria-atomic="true">
      {message}
    </div>
  );
}
