// @vitest-environment node
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseYaml } from "@ecomm/manifest";
import { FACTORY_ROOT, loadRegistry } from "@ecomm/registry";
import { generateShop, verifyShop, writeShop } from "./index.js";
import { contentSecurityPolicy } from "./deploy.js";

const reg = loadRegistry();
const raw = (name: string) => parseYaml(readFileSync(join(FACTORY_ROOT, "fixtures", "manifests", name), "utf8")) as Record<string, unknown>;

describe("LICENSE and own-server deploy kit (ECOMMGEN-182)", () => {
  const showcase = generateShop(raw("showcase-electronics.yaml"), { registry: reg });
  const files = new Map(showcase.files.map((f) => [f.path, f]));

  it("plans the seeds as user-owned files only when the manifest asks for them", () => {
    for (const p of ["LICENSE", "Dockerfile", ".dockerignore", "deploy/Caddyfile", "deploy/docker-compose.yml", "docs/deploy.md"]) expect(files.get(p)?.owner, p).toBe("user");
    const draft = generateShop(raw("example-draft.yaml"), { registry: reg });
    expect(draft.files.some((f) => f.path === "LICENSE" || f.path === "Dockerfile")).toBe(false);
  });

  it("writes the MIT license from the manifest, without reading the clock", () => {
    const lic = files.get("LICENSE")!.content.toString("utf8");
    expect(lic).toMatch(/^MIT License\n\nCopyright \(c\) 2026 Mariusz Walczak\n/);
  });

  it("Caddyfile sends a CSP and security headers; compose and Dockerfile are hardened", () => {
    const caddy = files.get("deploy/Caddyfile")!.content.toString("utf8");
    const csp = contentSecurityPolicy("shopify");
    expect(caddy).toContain(`Content-Security-Policy "${csp}"`);
    for (const d of ["frame-ancestors 'none'", "object-src 'none'", "img-src 'self' data: https://cdn.shopify.com"]) expect(csp).toContain(d);
    expect(contentSecurityPolicy("mock")).toContain("img-src 'self' data:;");
    for (const h of ["Strict-Transport-Security", "X-Content-Type-Options", "Referrer-Policy"]) expect(caddy).toContain(h);
    const compose = files.get("deploy/docker-compose.yml")!.content.toString("utf8");
    expect(compose).toContain("name: voltaic-supply");
    expect(compose).toContain("read_only: true");
    expect(compose).toContain("# env_file: ../.env");
    const docker = files.get("Dockerfile")!.content.toString("utf8");
    expect(docker).toContain("USER node");
    expect(docker).toContain("HEALTHCHECK");
    expect(docker).toContain('CMD ["node", "server.mjs"]');
    // TLS ends at Caddy: without trust proxy React Router rejects every action POST (Origin https != request http).
    const server = files.get("storefront/server.mjs")!;
    expect(server.owner).toBe("generated");
    expect(server.content.toString("utf8")).toContain('"loopback, uniquelocal"');
    expect(JSON.parse(files.get("storefront/package.json")!.content.toString("utf8")).scripts.start).toBe("node server.mjs");
  });

  it("keeps existing user files on --force and verify ignores them", () => {
    const dir = mkdtempSync(join(tmpdir(), "ecomm-deploy-"));
    try {
      writeShop(showcase, dir);
      writeFileSync(join(dir, "LICENSE"), "custom\n");
      mkdirSync(join(dir, "deploy"), { recursive: true });
      writeFileSync(join(dir, "deploy", "Caddyfile"), "custom\n");
      const report = writeShop(showcase, dir, { force: true });
      expect(report.keptUser).toEqual(expect.arrayContaining(["LICENSE", "deploy/Caddyfile"]));
      expect(readFileSync(join(dir, "LICENSE"), "utf8")).toBe("custom\n");
      expect(verifyShop(dir, { registry: reg }).ok).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
