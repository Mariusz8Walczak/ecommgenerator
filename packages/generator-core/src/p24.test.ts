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

/** Przelewy24 module for WooCommerce: sign formulas, the dev fake and generator planning. */
const FAKE_DIR = join(FACTORY_ROOT, "starters/woocommerce/dev/fake-p24");
type Sign = {
  signRegister(p: { sessionId: string; merchantId: number; amount: number; currency: string }, crc: string): string;
  signVerify(p: { sessionId: string; orderId: number; amount: number; currency: string }, crc: string): string;
  signNotification(n: Record<string, unknown>, crc: string): string;
};
type Fake = { createFakeP24(cfg: Record<string, unknown>): Server };
const load = async <T>(file: string) => (await import(pathToFileURL(join(FAKE_DIR, file)).href)) as T;

describe("Przelewy24 sign (developers.przelewy24.pl, 'Calculating Sign')", () => {
  // Inputs from the documentation examples; expected hashes computed with PHP 8.4
  // hash('sha384', json_encode($p, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)) - the formula the docs prescribe.
  it("matches PHP json_encode + sha384 for register, verify and notification", async () => {
    const s = await load<Sign>("sign.mjs");
    const crc = "crc-from-p24-panel";
    expect(s.signRegister({ sessionId: "unique-session-id", merchantId: 999999, amount: 1234, currency: "PLN" }, crc)).toBe(
      "1720ad689f5306f150fb7428482071f2c378f5855604ed83ebca2cee1332c502056070591a29a58107e34ec8fe08e851",
    );
    expect(s.signVerify({ sessionId: "unique-session-id", orderId: 999999, amount: 1234, currency: "PLN" }, crc)).toBe(
      "0c46134fe62afb0eec859a751c7d062681074b47f34715d2b8863e409acda2e847c9f166163d0be15c76daaed21ffba9",
    );
    expect(s.signRegister({ sessionId: "sessionId", merchantId: 999999, amount: 1000, currency: "PLN" }, "crc")).toBe(
      "a34cf822f00b51d8d75e2d21334d6ffb5f2fac8408574f4cd7d4897f07ed61312244f9875e18ce63a4fbe2668d7ffc30",
    );
    // unicode + slash: unescaped, as with JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES
    const n = { merchantId: 999999, posId: 999999, sessionId: "12-abc/ł", amount: 1234, originAmount: 1234, currency: "PLN", orderId: 300000001, methodId: 154, statement: "p24-Zamówienie/12" };
    expect(s.signNotification(n, crc)).toBe("cc93854242895d515da20a8cd4c10c77b72ec28ed9774b94e0544aa3a74351889df88adaa1d3eacb6d8ac0f66e4068ea");
  });
});

describe("fake P24 server (dev only)", () => {
  const cfg = { merchantId: 111111, posId: 111111, apiKey: "test-api-key", crc: "test-crc" };
  const notifications: Record<string, unknown>[] = [];
  let server: Server;
  let base = "";
  let s: Sign;
  const auth = { Authorization: `Basic ${Buffer.from(`${cfg.posId}:${cfg.apiKey}`).toString("base64")}`, "Content-Type": "application/json" };

  beforeAll(async () => {
    s = await load<Sign>("sign.mjs");
    const { createFakeP24 } = await load<Fake>("server.mjs");
    const fakeFetch = async (_url: string, init: RequestInit) => {
      notifications.push(JSON.parse(String(init.body)) as Record<string, unknown>);
      return new Response("{}", { status: 200 });
    };
    server = createFakeP24({ ...cfg, fetch: fakeFetch });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => new Promise<void>((r) => server.close(() => r())));

  it("testAccess needs Basic auth posId:apiKey", async () => {
    expect((await fetch(`${base}/api/v1/testAccess`)).status).toBe(401);
    expect(await (await fetch(`${base}/api/v1/testAccess`, { headers: auth })).json()).toEqual({ data: true, error: "" });
  });

  it("register -> pay (signed notification) -> verify; bad signs are refused", async () => {
    const reg = { merchantId: 111111, posId: 111111, sessionId: "42-abc", amount: 2599, currency: "PLN", description: "Zamówienie 42", email: "a@example.com", country: "PL", language: "pl", urlReturn: "http://shop/dziekujemy/42", urlStatus: "http://wp/wp-json/ecomm/v1/p24/status" };
    const bad = await fetch(`${base}/api/v1/transaction/register`, { method: "POST", headers: auth, body: JSON.stringify({ ...reg, sign: "x" }) });
    expect(bad.status).toBe(400);
    const ok = await fetch(`${base}/api/v1/transaction/register`, { method: "POST", headers: auth, body: JSON.stringify({ ...reg, sign: s.signRegister(reg, cfg.crc) }) });
    const { data } = (await ok.json()) as { data: { token: string } };
    expect(data.token).toMatch(/^[A-Z0-9]+$/);

    const page = await (await fetch(`${base}/trnRequest/${data.token}`)).text();
    expect(page).toContain("Zapłać");
    const pay = await fetch(`${base}/trnRequest/${data.token}/pay`, { method: "POST", redirect: "manual" });
    expect(pay.status).toBe(303);
    expect(pay.headers.get("location")).toBe(reg.urlReturn);
    const n = notifications.at(-1)!;
    expect(n["sign"]).toBe(s.signNotification(n, cfg.crc));
    expect(n).toMatchObject({ merchantId: 111111, posId: 111111, sessionId: "42-abc", amount: 2599, originAmount: 2599, currency: "PLN" });

    const v = { merchantId: 111111, posId: 111111, sessionId: "42-abc", amount: 2599, currency: "PLN", orderId: Number(n["orderId"]) };
    const vBad = await fetch(`${base}/api/v1/transaction/verify`, { method: "PUT", headers: auth, body: JSON.stringify({ ...v, sign: s.signVerify({ ...v, amount: 1 }, cfg.crc) }) });
    expect(vBad.status).toBe(400);
    const vOk = await fetch(`${base}/api/v1/transaction/verify`, { method: "PUT", headers: auth, body: JSON.stringify({ ...v, sign: s.signVerify(v, cfg.crc) }) });
    expect(await vOk.json()).toEqual({ data: { status: "success" }, responseCode: 0 });

    await fetch(`${base}/trnRequest/${data.token}/pay?tamper=sign&json=1`, { method: "POST" });
    const t = notifications.at(-1)!;
    expect(t["sign"]).not.toBe(s.signNotification(t, cfg.crc));
  });
});

describe("generator: payment.przelewy24 on WooCommerce", () => {
  const raw = (name: string) => parseYaml(readFileSync(join(FACTORY_ROOT, "fixtures/manifests", name), "utf8")) as Record<string, unknown>;
  const result = generateShop(raw("juice-press.yaml"));
  const files = new Map(result.files.map((f) => [f.path, f]));

  it("ships the gateway mu-plugin and enables ecomm_p24 in store.json", () => {
    expect(result.ctx.modules.some((m) => m.id === "payment.przelewy24")).toBe(true);
    expect(files.get("backend/mu-plugins/ecomm-p24.php")?.owner).toBe("generated");
    const store = JSON.parse(files.get("backend/config/store.json")!.content.toString("utf8"));
    expect(store.payments).toEqual(["bacs", "ecomm_p24"]);
  });

  it("README documents P24 config and no longer lists P24 as a manual plugin", () => {
    const readme = files.get("backend/README.md")!.content.toString("utf8");
    expect(readme).toContain("## Przelewy24");
    expect(readme).not.toMatch(/Wtyczki do instalacji ręcznej[\s\S]*payment\.przelewy24/);
    const plugins = JSON.parse(files.get("backend/config/plugins.json")!.content.toString("utf8")).plugins as { module: string }[];
    expect(plugins.some((p) => p.module === "payment.przelewy24")).toBe(false);
  });

  it("env and compose carry only secret names; the dev fake is never shipped", () => {
    const env = files.get("backend/.env.example")!.content.toString("utf8");
    for (const k of ["P24_MERCHANT_ID", "P24_POS_ID", "P24_API_KEY", "P24_CRC_KEY"]) expect(env).toMatch(new RegExp(`^${k}=$`, "m"));
    expect(files.get("backend/docker-compose.yml")!.content.toString("utf8")).toContain("P24_CRC_KEY: ${P24_CRC_KEY:-}");
    expect(result.files.some((f) => f.path.includes("fake-p24") || f.path.startsWith("backend/dev/"))).toBe(false);
  });

  it("shops without the module get no P24 gateway", () => {
    const m = raw("juice-press.yaml");
    m["features"] = (m["features"] as string[]).filter((f) => f !== "payment.przelewy24");
    const r = generateShop(m);
    expect(r.files.some((f) => f.path === "backend/mu-plugins/ecomm-p24.php")).toBe(false);
    const store = JSON.parse(r.files.find((f) => f.path === "backend/config/store.json")!.content.toString("utf8"));
    expect(store.payments).not.toContain("ecomm_p24");
  });
});
