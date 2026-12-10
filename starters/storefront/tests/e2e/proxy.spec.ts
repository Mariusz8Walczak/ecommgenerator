import { expect, test } from "@playwright/test";
import { acceptConsent, addFirstProductToCart } from "./helpers";

/**
 * ECOMMGEN-184: behind a TLS-terminating proxy the browser sends `Origin: https://<host>` while the app is reached over
 * HTTP. server.mjs trusts X-Forwarded-Proto from loopback/private addresses, so the cart action must pass React Router's
 * CSRF origin check; the same request without the proxy header must still be rejected (the check stays on).
 */
test("cart action works behind a TLS proxy and the CSRF origin check stays on", async ({ page, baseURL }) => {
  await acceptConsent(page);
  const captured = page.waitForRequest((r) => r.method() === "POST" && new URL(r.url()).pathname.endsWith(".data"));
  await addFirstProductToCart(page);
  const req = await captured;
  const host = new URL(baseURL!).host;
  const headers = { "content-type": req.headers()["content-type"] ?? "application/json", origin: `https://${host}` };

  const behindProxy = await page.request.post(req.url(), { headers: { ...headers, "x-forwarded-proto": "https" }, data: req.postDataBuffer() ?? "" });
  expect(behindProxy.status(), "proxied HTTPS action is accepted").toBe(200);

  const spoofed = await page.request.post(req.url(), { headers, data: req.postDataBuffer() ?? "" });
  expect(spoofed.status(), "https Origin on a plain HTTP request is still rejected").toBe(400);
});
