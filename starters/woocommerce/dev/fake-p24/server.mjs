// Fake Przelewy24 REST API v1 for local E2E. TEST ONLY - never shipped to shops (the generator copies an
// explicit file list, WOO_COPIED, which does not include dev/). No dependencies, Node >= 22.
//
// Implements: GET /api/v1/testAccess, POST /api/v1/transaction/register, PUT /api/v1/transaction/verify
// (Basic auth posId:apiKey, sign checks as in sign.mjs), GET /trnRequest/{token} (payment page with "Zapłać"),
// POST /trnRequest/{token}/pay (sends the signed urlStatus notification, then 303 to urlReturn).
// Test hooks: /trnRequest/{token}/pay?tamper=sign|amount sends a broken notification; ?json=1 answers with
// JSON instead of the redirect. GET /__state lists transactions (no secrets).
//
// Env: P24_MERCHANT_ID, P24_POS_ID (default merchant), P24_API_KEY, P24_CRC_KEY - the same names the shop uses;
// FAKE_P24_PORT (default 8080); FAKE_P24_NOTIFY_REWRITE="http://localhost:8094=>http://host.docker.internal:8094"
// rewrites the urlStatus prefix (the WordPress URL as seen from this container).
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import { signNotification, signRegister, signVerify } from "./sign.mjs";

const REQUIRED_REGISTER = ["merchantId", "posId", "sessionId", "amount", "currency", "description", "email", "country", "language", "urlReturn", "sign"];
const REQUIRED_VERIFY = ["merchantId", "posId", "sessionId", "amount", "currency", "orderId", "sign"];

export function createFakeP24(cfg) {
  const merchantId = Number(cfg.merchantId);
  const posId = Number(cfg.posId || cfg.merchantId);
  const { apiKey, crc } = cfg;
  const rewrite = cfg.notifyRewrite ? cfg.notifyRewrite.split("=>") : null;
  const fetchImpl = cfg.fetch ?? fetch;
  /** token -> transaction */
  const trx = new Map();
  let nextOrderId = 300000001;

  const send = (res, code, body, headers = {}) => {
    res.writeHead(code, { "Content-Type": "application/json", ...headers });
    res.end(JSON.stringify(body));
  };
  const html = (res, code, body) => {
    res.writeHead(code, { "Content-Type": "text/html; charset=utf-8" });
    res.end(body);
  };
  const authorized = (req) => {
    const h = req.headers.authorization ?? "";
    if (!h.startsWith("Basic ")) return false;
    return Buffer.from(h.slice(6), "base64").toString("utf8") === `${posId}:${apiKey}`;
  };
  const readBody = async (req) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    if (!raw) return {};
    if ((req.headers["content-type"] ?? "").includes("application/json")) return JSON.parse(raw);
    return Object.fromEntries(new URLSearchParams(raw));
  };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const notifyUrl = (u) => (rewrite && u.startsWith(rewrite[0]) ? rewrite[1] + u.slice(rewrite[0].length) : u);

  async function pay(t, tamper) {
    if (!t.orderId) t.orderId = nextOrderId++;
    const n = {
      merchantId,
      posId,
      sessionId: t.sessionId,
      amount: tamper === "amount" ? t.amount - 1 : t.amount,
      originAmount: t.amount,
      currency: t.currency,
      orderId: t.orderId,
      methodId: 154, // BLIK in the P24 method list; any int is valid here
      statement: `p24-${String(t.orderId).slice(-6)}`,
    };
    n.sign = signNotification(n, crc);
    if (tamper === "sign") n.sign = n.sign.replace(/^./, (c) => (c === "0" ? "1" : "0"));
    let status = 0;
    let body = "";
    if (t.urlStatus) {
      try {
        const r = await fetchImpl(notifyUrl(t.urlStatus), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(n) });
        status = r.status;
        body = await r.text();
      } catch (e) {
        body = String(e);
      }
    }
    t.notifications.push({ tamper: tamper ?? null, status });
    return { notification: { ...n, sign: "(hidden)" }, notifyStatus: status, notifyBody: body };
  }

  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://fake");
      const p = url.pathname;
      if (p === "/api/v1/testAccess" && req.method === "GET") {
        if (!authorized(req)) return send(res, 401, { error: "Incorrect authentication", code: 401 });
        return send(res, 200, { data: true, error: "" });
      }
      if (p === "/api/v1/transaction/register" && req.method === "POST") {
        if (!authorized(req)) return send(res, 401, { error: "Incorrect authentication", code: 401 });
        const b = await readBody(req);
        const missing = REQUIRED_REGISTER.filter((k) => b[k] === undefined || b[k] === "");
        if (missing.length) return send(res, 400, { error: `Invalid input data: ${missing.join(",")}`, code: 400 });
        if (Number(b.merchantId) !== merchantId || Number(b.posId) !== posId) return send(res, 400, { error: "Invalid merchantId/posId", code: 400 });
        if (!Number.isInteger(b.amount) || b.amount <= 0) return send(res, 400, { error: "Invalid amount", code: 400 });
        if (b.sign !== signRegister(b, crc)) return send(res, 400, { error: "Incorrect sign", code: 400 });
        if ([...trx.values()].some((t) => t.sessionId === b.sessionId)) return send(res, 400, { error: "sessionId already used", code: 400 });
        const token = randomBytes(18).toString("hex").toUpperCase();
        trx.set(token, { token, sessionId: b.sessionId, amount: b.amount, currency: b.currency, description: b.description, urlReturn: b.urlReturn, urlStatus: b.urlStatus ?? "", orderId: 0, verified: false, notifications: [] });
        return send(res, 200, { data: { token }, responseCode: 0 });
      }
      if (p === "/api/v1/transaction/verify" && req.method === "PUT") {
        if (!authorized(req)) return send(res, 401, { error: "Incorrect authentication", code: 401 });
        const b = await readBody(req);
        const missing = REQUIRED_VERIFY.filter((k) => b[k] === undefined || b[k] === "");
        if (missing.length) return send(res, 400, { error: `Invalid input data: ${missing.join(",")}`, code: 400 });
        if (b.sign !== signVerify(b, crc)) return send(res, 400, { error: "Incorrect sign", code: 400 });
        const t = [...trx.values()].find((x) => x.sessionId === b.sessionId && x.orderId === Number(b.orderId));
        if (!t || t.amount !== Number(b.amount) || t.currency !== b.currency) return send(res, 400, { error: "Transaction not found or data mismatch", code: 400 });
        t.verified = true;
        return send(res, 200, { data: { status: "success" }, responseCode: 0 });
      }
      if (p === "/__state" && req.method === "GET") {
        return send(res, 200, [...trx.values()].map(({ token, sessionId, amount, currency, orderId, verified, notifications }) => ({ token, sessionId, amount, currency, orderId, verified, notifications })));
      }
      const m = /^\/trnRequest\/([A-Za-z0-9]+)(\/pay)?$/.exec(p);
      if (m) {
        const t = trx.get(m[1]);
        if (!t) return html(res, 404, "<h1>err51: nieznany token</h1>");
        if (!m[2] && req.method === "GET") {
          const zl = (t.amount / 100).toFixed(2).replace(".", ",");
          return html(
            res,
            200,
            `<!doctype html><html lang="pl"><meta charset="utf-8"><title>Fake Przelewy24</title><body><h1>Fake Przelewy24 (test)</h1><p>${esc(t.description)}</p><p>Kwota: <strong>${zl} ${esc(t.currency)}</strong></p><form method="post" action="/trnRequest/${t.token}/pay"><button type="submit">Zapłać</button></form><p><a href="${esc(t.urlReturn)}">Anuluj i wróć do sklepu</a></p></body></html>`,
          );
        }
        if (m[2] && req.method === "POST") {
          const result = await pay(t, url.searchParams.get("tamper") ?? undefined);
          if (url.searchParams.get("json") === "1") return send(res, 200, { ...result, urlReturn: t.urlReturn });
          res.writeHead(303, { Location: t.urlReturn });
          return res.end();
        }
      }
      return send(res, 404, { error: "Not found", code: 404 });
    } catch (e) {
      return send(res, 500, { error: String(e), code: 500 });
    }
  });
  return server;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const env = process.env;
  for (const k of ["P24_MERCHANT_ID", "P24_API_KEY", "P24_CRC_KEY"]) {
    if (!env[k]) {
      console.error(`fake-p24: missing ${k}`);
      process.exit(1);
    }
  }
  const port = Number(env.FAKE_P24_PORT || 8080);
  createFakeP24({ merchantId: env.P24_MERCHANT_ID, posId: env.P24_POS_ID, apiKey: env.P24_API_KEY, crc: env.P24_CRC_KEY, notifyRewrite: env.FAKE_P24_NOTIFY_REWRITE }).listen(port, () =>
    console.log(`fake-p24 listening on :${port}`),
  );
}
