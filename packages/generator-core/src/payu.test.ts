// @vitest-environment node
import { readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parseYaml } from "@ecomm/manifest";
import { FACTORY_ROOT } from "@ecomm/registry";
import { generateShop } from "./index.js";

/** PayU module for WooCommerce: notification signature, the dev fake and generator planning. */
const FAKE_DIR = join(FACTORY_ROOT, "starters/woocommerce/dev/fake-payu");
type Sign = {
  signBody(raw: string, key: string, algorithm?: string): string;
  signatureHeader(raw: string, key: string, algorithm?: string): string;
  parseSignatureHeader(h: string): Record<string, string>;
  verifySignatureHeader(raw: string, header: string, key: string): boolean;
};
type Fake = { createFakePayU(cfg: Record<string, unknown>): Server };
const load = async <T>(file: string) => (await import(pathToFileURL(join(FAKE_DIR, file)).href)) as T;

describe("PayU notification signature (developers.payu.com, 'Verification of Notifications Signature')", () => {
  // The docs give the formula (hash(body + second key)) but no complete vector (body + key + signature), so the
  // expected values below are PHP 8.4 md5()/hash('sha256') of the same input - the formula the docs and the
  // official SDK (OpenPayU_Util::verifySignature) use. Key = public sandbox POS second key from the docs.
  const key = "b6ca15b0d1020e8094d9b5f8d163db54";
  const body = '{"order":{"orderId":"LDLW5N7MF4140324GUEST000P01","extOrderId":"42-abc","merchantPosId":"300746","currencyCode":"PLN","totalAmount":"200","status":"COMPLETED"}}';

  it("md5 / sha256 of raw body + second key", async () => {
    const s = await load<Sign>("sign.mjs");
    expect(s.signBody(body, key)).toBe("9c7409fcc4bb7aa152d7b47406ef1b31");
    expect(s.signBody(body, key, "SHA-256")).toBe("769de8b83c16c73c1a5b5cf17fa75cdef083d91604c7228f019d23d42a62e121");
  });

  it("parses the documented header and verifies against the raw body", async () => {
    const s = await load<Sign>("sign.mjs");
    expect(s.parseSignatureHeader("sender=checkout;signature=d47d8a771d558c29285887febddd9327;algorithm=MD5;content=DOCUMENT")).toEqual({
      sender: "checkout", signature: "d47d8a771d558c29285887febddd9327", algorithm: "MD5", content: "DOCUMENT",
    });
    const h = s.signatureHeader(body, key);
    expect(h).toMatch(/^sender=checkout;signature=[0-9a-f]{32};algorithm=MD5;content=DOCUMENT$/);
    expect(s.verifySignatureHeader(body, h, key)).toBe(true);
    expect(s.verifySignatureHeader(body.replace('"200"', '"199"'), h, key)).toBe(false);
    expect(s.verifySignatureHeader(body, h, "other-key")).toBe(false);
    expect(s.verifySignatureHeader(body, s.signatureHeader(body, key, "SHA-256"), key)).toBe(true);
    expect(s.verifySignatureHeader(body, h.replace("MD5", "CRC32"), key)).toBe(false);
  });
});

describe("fake PayU server (dev only)", () => {
  const cfg = { posId: "300746", clientSecret: "test-client-secret", md5Key: "test-second-key", publicBase: "http://payu.test" };
  const received: { body: string; signature: string }[] = [];
  let server: Server;
  let base = "";
  let s: Sign;

  beforeAll(async () => {
    s = await load<Sign>("sign.mjs");
    const { createFakePayU } = await load<Fake>("server.mjs");
    const fakeFetch = async (_url: string, init: RequestInit) => {
      received.push({ body: String(init.body), signature: String((init.headers as Record<string, string>)["OpenPayu-Signature"]) });
      return new Response("{}", { status: 200 });
    };
    server = createFakePayU({ ...cfg, fetch: fakeFetch });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => new Promise<void>((r) => server.close(() => r())));

  const oauth = (secret: string, type = "application/x-www-form-urlencoded") =>
    fetch(`${base}/pl/standard/user/oauth/authorize`, {
      method: "POST",
      headers: { "Content-Type": type },
      body: new URLSearchParams({ grant_type: "client_credentials", client_id: cfg.posId, client_secret: secret }).toString(),
    });

  it("OAuth client_credentials needs the right secret and form content type", async () => {
    expect((await oauth("bad")).status).toBe(401);
    expect((await oauth(cfg.clientSecret, "application/json")).status).toBe(401);
    const t = (await (await oauth(cfg.clientSecret)).json()) as Record<string, unknown>;
    expect(t).toMatchObject({ token_type: "bearer", expires_in: 43199, grant_type: "client_credentials" });
  });

  it("create order (302 + redirectUri) -> pay -> signed COMPLETED notification -> GET order; cancel and tamper hooks", async () => {
    const { access_token } = (await (await oauth(cfg.clientSecret)).json()) as { access_token: string };
    const auth = { Authorization: `Bearer ${access_token}`, "Content-Type": "application/json" };
    const order = {
      notifyUrl: "http://wp/wp-json/ecomm/v1/payu/notify", continueUrl: "http://shop/dziekujemy/42", customerIp: "127.0.0.1",
      merchantPosId: "300746", description: "Zamówienie 42", currencyCode: "PLN", totalAmount: "2599", extOrderId: "42-abc",
      products: [{ name: "Sok", unitPrice: "2599", quantity: "1" }],
    };
    expect((await fetch(`${base}/api/v2_1/orders`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(order) })).status).toBe(401);
    expect((await fetch(`${base}/api/v2_1/orders`, { method: "POST", headers: auth, body: JSON.stringify({ ...order, merchantPosId: "1" }) })).status).toBe(400);
    const created = await fetch(`${base}/api/v2_1/orders`, { method: "POST", headers: auth, body: JSON.stringify(order), redirect: "manual" });
    expect(created.status).toBe(302);
    const c = (await created.json()) as { status: { statusCode: string }; redirectUri: string; orderId: string };
    expect(c.status.statusCode).toBe("SUCCESS");
    expect(c.redirectUri).toBe(`http://payu.test/pay/${c.orderId}`);
    expect(created.headers.get("location")).toBe(c.redirectUri);
    const dup = await fetch(`${base}/api/v2_1/orders`, { method: "POST", headers: auth, body: JSON.stringify(order), redirect: "manual" });
    expect(((await dup.json()) as { status: { statusCode: string } }).status.statusCode).toBe("ERROR_ORDER_NOT_UNIQUE");

    expect(await (await fetch(`${base}/pay/${c.orderId}`)).text()).toContain("Zapłać");
    const pay = await fetch(`${base}/pay/${c.orderId}`, { method: "POST", redirect: "manual" });
    expect(pay.status).toBe(303);
    expect(pay.headers.get("location")).toBe(order.continueUrl);
    const n = received.at(-1)!;
    expect(s.verifySignatureHeader(n.body, n.signature, cfg.md5Key)).toBe(true);
    const nb = JSON.parse(n.body) as { order: Record<string, unknown>; properties: { name: string }[] };
    expect(nb.order).toMatchObject({ orderId: c.orderId, extOrderId: "42-abc", merchantPosId: "300746", totalAmount: "2599", currencyCode: "PLN", status: "COMPLETED" });
    expect(nb.properties[0]!.name).toBe("PAYMENT_ID");

    const got = (await (await fetch(`${base}/api/v2_1/orders/${c.orderId}`, { headers: { Authorization: auth.Authorization } })).json()) as { orders: { status: string }[] };
    expect(got.orders[0]!.status).toBe("COMPLETED");

    await fetch(`${base}/pay/${c.orderId}?tamper=sign&json=1`, { method: "POST" });
    expect(s.verifySignatureHeader(received.at(-1)!.body, received.at(-1)!.signature, cfg.md5Key)).toBe(false);
    await fetch(`${base}/pay/${c.orderId}?tamper=amount&json=1`, { method: "POST" });
    const t = received.at(-1)!;
    expect(s.verifySignatureHeader(t.body, t.signature, cfg.md5Key)).toBe(true);
    expect((JSON.parse(t.body) as { order: { totalAmount: string } }).order.totalAmount).toBe("2598");

    const c2 = (await (await fetch(`${base}/api/v2_1/orders`, { method: "POST", headers: auth, body: JSON.stringify({ ...order, extOrderId: "42-def" }), redirect: "manual" })).json()) as { orderId: string };
    await fetch(`${base}/pay/${c2.orderId}?status=CANCELED&json=1`, { method: "POST" });
    expect((JSON.parse(received.at(-1)!.body) as { order: { status: string } }).order.status).toBe("CANCELED");
  });
});

describe("generator: payment.payu on WooCommerce", () => {
  const raw = (name: string) => parseYaml(readFileSync(join(FACTORY_ROOT, "fixtures/manifests", name), "utf8")) as Record<string, unknown>;
  const withPayu = () => {
    const m = raw("juice-press.yaml");
    m["features"] = [...(m["features"] as string[]), "payment.payu"];
    return m;
  };
  const result = generateShop(withPayu());
  const files = new Map(result.files.map((f) => [f.path, f]));

  it("ships the gateway mu-plugin and enables ecomm_payu in store.json", () => {
    expect(result.ctx.modules.some((m) => m.id === "payment.payu")).toBe(true);
    expect(files.get("backend/mu-plugins/ecomm-payu.php")?.owner).toBe("generated");
    const store = JSON.parse(files.get("backend/config/store.json")!.content.toString("utf8"));
    expect(store.payments).toEqual(["bacs", "ecomm_p24", "ecomm_payu"]);
  });

  it("README documents PayU config and it is not a manual plugin", () => {
    const readme = files.get("backend/README.md")!.content.toString("utf8");
    expect(readme).toContain("## PayU");
    expect(readme).toContain("/wp-json/ecomm/v1/payu/notify");
    expect(readme).not.toMatch(/Wtyczki do instalacji ręcznej[\s\S]*payment\.payu/);
    const plugins = JSON.parse(files.get("backend/config/plugins.json")!.content.toString("utf8")).plugins as { module: string }[];
    expect(plugins.some((p) => p.module === "payment.payu")).toBe(false);
  });

  it("env and compose carry only secret names; the dev fake is never shipped", () => {
    const env = files.get("backend/.env.example")!.content.toString("utf8");
    for (const k of ["PAYU_POS_ID", "PAYU_CLIENT_ID", "PAYU_CLIENT_SECRET", "PAYU_MD5_KEY", "PAYU_API_BASE"]) expect(env).toMatch(new RegExp(`^${k}=$`, "m"));
    const compose = files.get("backend/docker-compose.yml")!.content.toString("utf8");
    expect(compose).toContain("PAYU_MD5_KEY: ${PAYU_MD5_KEY:-}");
    expect(compose).toContain("'PAYU_MD5_KEY'");
    expect(result.files.some((f) => f.path.includes("fake-payu") || f.path.startsWith("backend/dev/"))).toBe(false);
  });

  it("shops without the module get no PayU gateway", () => {
    const r = generateShop(raw("juice-press.yaml"));
    expect(r.files.some((f) => f.path === "backend/mu-plugins/ecomm-payu.php")).toBe(false);
    const store = JSON.parse(r.files.find((f) => f.path === "backend/config/store.json")!.content.toString("utf8"));
    expect(store.payments).not.toContain("ecomm_payu");
  });

  it("generation with PayU is deterministic", () => {
    const again = generateShop(withPayu());
    expect(again.files.map((f) => [f.path, f.content.toString("base64")])).toEqual(result.files.map((f) => [f.path, f.content.toString("base64")]));
  });
});
