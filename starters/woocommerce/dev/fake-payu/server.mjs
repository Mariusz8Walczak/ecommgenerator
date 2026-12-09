// Fake PayU REST API 2.1 for local E2E. TEST ONLY - never shipped to shops (the generator copies an explicit
// file list, WOO_COPIED, which does not include dev/). No dependencies, Node >= 22.
//
// Implements: POST /pl/standard/user/oauth/authorize (client_credentials, form-urlencoded),
// POST /api/v2_1/orders (Bearer; answers 302 + JSON with redirectUri, like PayU), GET /api/v2_1/orders/{orderId},
// GET /pay/{orderId} (payment page with "Zapłać" / "Anuluj"), POST /pay/{orderId} (sends the signed COMPLETED
// notification to notifyUrl, then 303 to continueUrl).
// Test hooks on POST /pay/{orderId}: ?status=CANCELED|PENDING, ?tamper=sign|amount, ?algorithm=SHA-256,
// ?json=1 (answer JSON instead of the redirect). Paying twice re-sends the notification (idempotency test).
// GET /__state lists orders (no secrets).
//
// Env: PAYU_POS_ID, PAYU_CLIENT_ID (default POS id), PAYU_CLIENT_SECRET, PAYU_MD5_KEY - the names the shop uses;
// FAKE_PAYU_PORT (default 8080); FAKE_PAYU_PUBLIC_BASE - base of redirectUri as seen by the browser;
// FAKE_PAYU_NOTIFY_REWRITE="http://localhost:8094=>http://host.docker.internal:8094" rewrites the notifyUrl prefix.
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import { signatureHeader } from "./sign.mjs";

const REQUIRED_ORDER = ["customerIp", "merchantPosId", "description", "currencyCode", "totalAmount", "products"];

export function createFakePayU(cfg) {
  const posId = String(cfg.posId);
  const clientId = String(cfg.clientId || cfg.posId);
  const { clientSecret, md5Key } = cfg;
  const publicBase = String(cfg.publicBase ?? "http://localhost:8097").replace(/\/$/, "");
  const rewrite = cfg.notifyRewrite ? cfg.notifyRewrite.split("=>") : null;
  const fetchImpl = cfg.fetch ?? fetch;
  const tokens = new Set();
  /** orderId -> order */
  const orders = new Map();
  let paymentId = 151471228;

  const send = (res, code, body, headers = {}) => {
    res.writeHead(code, { "Content-Type": "application/json;charset=UTF-8", ...headers });
    res.end(JSON.stringify(body));
  };
  const html = (res, code, body) => {
    res.writeHead(code, { "Content-Type": "text/html; charset=utf-8" });
    res.end(body);
  };
  const readRaw = async (req) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    return raw;
  };
  const bearer = (req) => tokens.has((req.headers.authorization ?? "").replace(/^Bearer\s+/i, ""));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const notifyUrl = (u) => (rewrite && u.startsWith(rewrite[0]) ? rewrite[1] + u.slice(rewrite[0].length) : u);
  const unauthorized = (res) => send(res, 401, { status: { statusCode: "UNAUTHORIZED", code: "UNAUTHORIZED", statusDesc: "Incorrect authentication" } });
  const view = (o) => ({
    orderId: o.orderId, extOrderId: o.extOrderId, orderCreateDate: o.orderCreateDate, notifyUrl: o.notifyUrl, customerIp: o.customerIp,
    merchantPosId: o.merchantPosId, description: o.description, currencyCode: o.currencyCode, totalAmount: o.totalAmount,
    ...(o.buyer ? { buyer: o.buyer } : {}), ...(o.status === "COMPLETED" ? { payMethod: { type: "PBL" } } : {}), products: o.products, status: o.status,
  });

  async function notify(o, { tamper, algorithm }) {
    const order = view(o);
    if (tamper === "amount") order.totalAmount = String(Number(o.totalAmount) - 1);
    const body = { order };
    if (o.status === "COMPLETED") {
      body.localReceiptDateTime = new Date().toISOString();
      body.properties = [{ name: "PAYMENT_ID", value: String(o.paymentId) }];
    }
    const raw = JSON.stringify(body);
    let header = signatureHeader(raw, md5Key, algorithm ?? "MD5");
    if (tamper === "sign") header = header.replace(/signature=(.)/, (_m, c) => `signature=${c === "0" ? "1" : "0"}`);
    let status = 0;
    let text = "";
    if (o.notifyUrl) {
      try {
        const r = await fetchImpl(notifyUrl(o.notifyUrl), { method: "POST", headers: { "Content-Type": "application/json;charset=UTF-8", "OpenPayu-Signature": header }, body: raw });
        status = r.status;
        text = await r.text();
      } catch (e) {
        text = String(e);
      }
    }
    o.notifications.push({ status: o.status, tamper: tamper ?? null, httpStatus: status });
    return { notification: body, notifyStatus: status, notifyBody: text };
  }

  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://fake");
      const p = url.pathname;
      if (p === "/pl/standard/user/oauth/authorize" && req.method === "POST") {
        // PayU: without Content-Type application/x-www-form-urlencoded the request returns 401.
        if (!(req.headers["content-type"] ?? "").includes("application/x-www-form-urlencoded")) return unauthorized(res);
        const f = new URLSearchParams(await readRaw(req));
        if (f.get("grant_type") !== "client_credentials") return send(res, 400, { error: "unsupported_grant_type", error_description: "Unsupported grant type" });
        if (f.get("client_id") !== clientId || f.get("client_secret") !== clientSecret) return send(res, 401, { error: "invalid_client", error_description: "Bad client credentials" });
        const token = [8, 4, 4, 4, 12].map((n) => randomBytes(n).toString("hex").slice(0, n)).join("-");
        tokens.add(token);
        return send(res, 200, { access_token: token, token_type: "bearer", expires_in: 43199, grant_type: "client_credentials" });
      }
      if (p === "/api/v2_1/orders" && req.method === "POST") {
        if (!bearer(req)) return unauthorized(res);
        const b = JSON.parse((await readRaw(req)) || "{}");
        const missing = REQUIRED_ORDER.filter((k) => b[k] === undefined || b[k] === "");
        if (missing.length) return send(res, 400, { status: { statusCode: "ERROR_SYNTAX", statusDesc: `Missing: ${missing.join(",")}` } });
        if (String(b.merchantPosId) !== posId) return send(res, 400, { status: { statusCode: "ERROR_INCONSISTENT_MERCHANT_POS_ID", statusDesc: "POS ID parameter in OAuth request does not match posId in OrderCreateRequest" } });
        if (typeof b.totalAmount !== "string" || !/^\d+$/.test(b.totalAmount) || Number(b.totalAmount) <= 0) return send(res, 400, { status: { statusCode: "ERROR_VALUE_INVALID", statusDesc: "totalAmount" } });
        if (!Array.isArray(b.products) || b.products.length === 0) return send(res, 400, { status: { statusCode: "ERROR_VALUE_MISSING", statusDesc: "products" } });
        if (b.extOrderId && [...orders.values()].some((o) => o.extOrderId === b.extOrderId)) return send(res, 400, { status: { statusCode: "ERROR_ORDER_NOT_UNIQUE", statusDesc: "Order already exists" } });
        const orderId = randomBytes(10).toString("hex").toUpperCase().slice(0, 18) + "GUEST000P01";
        orders.set(orderId, {
          orderId, extOrderId: b.extOrderId ?? "", orderCreateDate: new Date().toISOString(), notifyUrl: b.notifyUrl ?? "", continueUrl: b.continueUrl ?? "",
          customerIp: b.customerIp, merchantPosId: String(b.merchantPosId), description: b.description, currencyCode: b.currencyCode,
          totalAmount: b.totalAmount, buyer: b.buyer, products: b.products, status: "NEW", paymentId: 0, notifications: [],
        });
        const redirectUri = `${publicBase}/pay/${orderId}`;
        return send(res, 302, { status: { statusCode: "SUCCESS" }, redirectUri, orderId, extOrderId: b.extOrderId }, { Location: redirectUri });
      }
      const g = /^\/api\/v2_1\/orders\/([A-Z0-9]+)$/.exec(p);
      if (g && req.method === "GET") {
        if (!bearer(req)) return unauthorized(res);
        const o = orders.get(g[1]);
        if (!o) return send(res, 404, { status: { statusCode: "DATA_NOT_FOUND", statusDesc: "Could not find data for given criteria." } });
        return send(res, 200, { orders: [view(o)], status: { statusCode: "SUCCESS", statusDesc: "Request processing successful" }, ...(o.paymentId ? { properties: [{ name: "PAYMENT_ID", value: String(o.paymentId) }] } : {}) });
      }
      if (p === "/__state" && req.method === "GET") {
        return send(res, 200, [...orders.values()].map(({ orderId, extOrderId, totalAmount, currencyCode, status, notifications }) => ({ orderId, extOrderId, totalAmount, currencyCode, status, notifications })));
      }
      const m = /^\/pay\/([A-Z0-9]+)$/.exec(p);
      if (m) {
        const o = orders.get(m[1]);
        if (!o) return html(res, 404, "<h1>Nieznane zamówienie</h1>");
        if (req.method === "GET") {
          const zl = (Number(o.totalAmount) / 100).toFixed(2).replace(".", ",");
          return html(
            res,
            200,
            `<!doctype html><html lang="pl"><meta charset="utf-8"><title>Fake PayU</title><body><h1>Fake PayU (test)</h1><p>${esc(o.description)}</p><p>Kwota: <strong>${zl} ${esc(o.currencyCode)}</strong></p><form method="post" action="/pay/${o.orderId}"><button type="submit">Zapłać</button></form><form method="post" action="/pay/${o.orderId}?status=CANCELED"><button type="submit">Anuluj płatność</button></form></body></html>`,
          );
        }
        if (req.method === "POST") {
          const wanted = url.searchParams.get("status") ?? "COMPLETED";
          if (!["COMPLETED", "CANCELED", "PENDING", "WAITING_FOR_CONFIRMATION"].includes(wanted)) return send(res, 400, { error: "bad status" });
          const tamper = url.searchParams.get("tamper") ?? undefined;
          if (!tamper && o.status !== "COMPLETED" && o.status !== "CANCELED") {
            o.status = wanted;
            if (wanted === "COMPLETED") o.paymentId = paymentId++;
          }
          const saved = o.status;
          if (tamper) o.status = wanted;
          const result = await notify(o, { tamper, algorithm: url.searchParams.get("algorithm") ?? undefined });
          o.status = saved;
          if (url.searchParams.get("json") === "1") return send(res, 200, { ...result, continueUrl: o.continueUrl });
          res.writeHead(303, { Location: o.continueUrl || publicBase });
          return res.end();
        }
      }
      return send(res, 404, { status: { statusCode: "DATA_NOT_FOUND" } });
    } catch (e) {
      return send(res, 500, { status: { statusCode: "ERROR_INTERNAL", statusDesc: String(e) } });
    }
  });
  return server;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const env = process.env;
  for (const k of ["PAYU_POS_ID", "PAYU_CLIENT_SECRET", "PAYU_MD5_KEY"]) {
    if (!env[k]) {
      console.error(`fake-payu: missing ${k}`);
      process.exit(1);
    }
  }
  const port = Number(env.FAKE_PAYU_PORT || 8080);
  createFakePayU({
    posId: env.PAYU_POS_ID, clientId: env.PAYU_CLIENT_ID, clientSecret: env.PAYU_CLIENT_SECRET, md5Key: env.PAYU_MD5_KEY,
    publicBase: env.FAKE_PAYU_PUBLIC_BASE, notifyRewrite: env.FAKE_PAYU_NOTIFY_REWRITE,
  }).listen(port, () => console.log(`fake-payu listening on :${port}`));
}
