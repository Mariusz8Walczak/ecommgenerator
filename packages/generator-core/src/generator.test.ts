// @vitest-environment node
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import YAML from "yaml";
import { parseYaml } from "@ecomm/manifest";
import { FACTORY_ROOT, loadRegistry } from "@ecomm/registry";
import { mockCatalogs } from "../../storefront-kit/src/mock/index.js";
import { GenerateError, generateShop, plan, resolveShop, verifyShop, writeShop, type GenerateResult } from "./index.js";

const FIXTURES = join(FACTORY_ROOT, "fixtures/manifests");
const SNAPSHOTS = join(FACTORY_ROOT, "fixtures/snapshots");
const raw = (name: string) => parseYaml(readFileSync(join(FIXTURES, name), "utf8")) as Record<string, unknown>;
const reg = loadRegistry();

const tmpRoot = mkdtempSync(join(tmpdir(), "ecomm-gen-"));
afterAll(() => rmSync(tmpRoot, { recursive: true, force: true }));
let n = 0;
const tmp = () => join(tmpRoot, `s${++n}`);

const byPath = (r: GenerateResult) => new Map(r.files.map((f) => [f.path, f]));
const fileText = (r: GenerateResult, path: string) => byPath(r).get(path)!.content.toString("utf8");

/** Golden view: list + owner + source; hashes only for files the generator renders (vendored copies mirror factory sources). */
function goldenFileList(r: GenerateResult) {
  return r.files.map((f) => ({ path: f.path, owner: f.owner, source: f.source.startsWith("copy:") ? "copy" : f.source, sha256: f.source.startsWith("copy:") ? "(vendored)" : f.sha256 }));
}

function treeBytes(dir: string): Map<string, string> {
  const out = new Map<string, string>();
  const walk = (rel: string) => {
    for (const e of readdirSync(join(dir, rel), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(r);
      else out.set(r, readFileSync(join(dir, r)).toString("base64"));
    }
  };
  walk("");
  return out;
}

describe.each([
  ["juice-press", "juice-press.yaml"],
  ["example-draft", "example-draft.yaml"],
  ["showcase-electronics", "showcase-electronics.yaml"],
])("golden snapshots: %s", (name, file) => {
  const result = generateShop(raw(file), { registry: reg });
  const dir = join(SNAPSHOTS, name);

  it("file list + lock (vendored hashes excluded)", async () => {
    await expect(`${JSON.stringify(goldenFileList(result), null, 2)}\n`).toMatchFileSnapshot(join(dir, "files.json"));
    const { files: _files, ...lockHead } = result.lock;
    await expect(`${JSON.stringify(lockHead, null, 2)}\n`).toMatchFileSnapshot(join(dir, "lock-head.json"));
  });

  it.each([
    "ecomm.manifest.yaml",
    "taskplan.json",
    "docs/00-brief.md",
    "docs/01-prd.md",
    "storefront/app/lib/shop.config.ts",
    "storefront/app/lib/preset-styles.ts",
    "storefront/app/brand-tokens.css",
    ".env.example",
  ].filter((p) => byPath(result).has(p)).concat(["backend/config/store.json", "backend/config/shipping.json", "backend/README.md"].filter((p) => byPath(result).has(p))))("rendered %s", async (path) => {
    await expect(fileText(result, path)).toMatchFileSnapshot(join(dir, path.replace(/\//g, "__")));
  });
});

describe("generated shop content", () => {
  const juice = generateShop(raw("juice-press.yaml"), { registry: reg });

  it("writes the recommender decision into the shop manifest", () => {
    const m = YAML.parse(fileText(juice, "ecomm.manifest.yaml")) as { platform: { choice: string; decidedBy: string }; template: { preset: string } };
    expect(m.platform).toMatchObject({ choice: "woocommerce", decidedBy: "recommender@0.1.0" });
    expect(m.template.preset).toBe("press-juice");
  });

  it("removes the factory-only preset switch and keeps one constant config", () => {
    expect(fileText(juice, "storefront/vite.config.ts")).not.toMatch(/STOREFRONT_PRESET|process\.env/);
    expect(fileText(juice, "storefront/app/lib/shop.config.ts")).not.toMatch(/process\.env|demoShops/);
    expect(fileText(juice, "storefront/app/lib/preset-styles.ts")).not.toMatch(/hearth-classic/);
  });

  it("marks overrides and notes as user-owned", () => {
    expect(juice.files.filter((f) => f.owner === "user").map((f) => f.path)).toEqual(["backend/config/product-mapping.json", "backend/config/shipping.json", "docs/notes/README.md", "storefront/app/overrides/components.ts"]);
  });

  it("vendors kit and template without tests, node_modules or build output", () => {
    const paths = juice.files.map((f) => f.path);
    expect(paths).toContain("packages/template-atelier/src/presets/press-juice/tokens.css");
    expect(paths).toContain("packages/storefront-kit/src/mock/index.ts");
    expect(paths.filter((p) => /\.test\.|node_modules|\/build\/|\.react-router/.test(p))).toEqual([]);
  });

  it("has no absolute paths, CRLF or BOM in any file", () => {
    for (const f of juice.files) {
      const s = f.content.toString("utf8");
      expect(s.includes("\r\n"), f.path).toBe(false);
      expect(s.charCodeAt(0) === 0xfeff, f.path).toBe(false);
      expect(s.includes(FACTORY_ROOT) || /[A-Z]:[\\/](projekty|Users)/i.test(s), f.path).toBe(false);
    }
  });

  it("shop lockfile matches the package.json specifiers of the generated workspace", () => {
    const lock = YAML.parse(fileText(juice, "pnpm-lock.yaml")) as { importers: Record<string, Record<string, Record<string, { specifier: string }>>> };
    const importers: Record<string, string> = { ".": "package.json", storefront: "storefront/package.json", "packages/template-atelier": "packages/template-atelier/package.json", "packages/storefront-kit": "packages/storefront-kit/package.json", "packages/commerce-clients/woocommerce": "packages/commerce-clients/woocommerce/package.json" };
    expect(Object.keys(lock.importers).sort()).toEqual(Object.keys(importers).sort());
    for (const [imp, pkgPath] of Object.entries(importers)) {
      const pkg = JSON.parse(fileText(juice, pkgPath)) as Record<string, Record<string, string> | undefined>;
      for (const kind of ["dependencies", "devDependencies"] as const) {
        const want = Object.fromEntries(Object.entries(pkg[kind] ?? {}).sort());
        const got = Object.fromEntries(Object.entries(lock.importers[imp]?.[kind] ?? {}).map(([k, v]) => [k, v.specifier]).sort());
        // peerDependencies are auto-installed by pnpm and appear as dependencies in the lockfile.
        for (const [k, v] of Object.entries(pkg["peerDependencies"] ?? {})) if (kind === "dependencies") want[k] = v;
        expect(Object.fromEntries(Object.entries(got).sort()), `${imp} ${kind} (refresh starters/shop-workspace/pnpm-lock.yaml)`).toEqual(Object.fromEntries(Object.entries(want).sort()));
      }
    }
  });

  it("every registry preset generates with a valid mock catalogue", () => {
    for (const p of reg.templates.flatMap((t) => t.presets)) {
      const m = raw("juice-press.yaml");
      (m["template"] as Record<string, unknown>)["preset"] = p.id;
      const r = generateShop(m, { registry: reg });
      expect(fileText(r, "storefront/app/lib/shop.config.ts")).toContain(`mockCatalog: ${JSON.stringify(p.mockCatalog)}`);
      expect(Object.keys(mockCatalogs)).toContain(p.mockCatalog);
    }
  });

  it("plan is sorted and unique", () => {
    const paths = plan(resolveShop(raw("fashion-campaign.yaml"), { registry: reg })).map((e) => e.path);
    expect(paths).toEqual([...paths].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)));
    expect(new Set(paths).size).toBe(paths.length);
  });
});

describe("determinism", () => {
  it("generates byte-identical output twice (in memory and on disk)", () => {
    const a = generateShop(raw("fashion-campaign.yaml"), { registry: reg });
    const b = generateShop(raw("fashion-campaign.yaml"));
    expect(b.lockContent.equals(a.lockContent)).toBe(true);
    const [d1, d2] = [tmp(), tmp()];
    writeShop(a, d1);
    writeShop(b, d2);
    expect(treeBytes(d2)).toEqual(treeBytes(d1));
  });

  it("is independent of key order in the manifest file", () => {
    const m = raw("juice-press.yaml");
    const reversed = Object.fromEntries(Object.entries(m).reverse());
    (reversed["features"] as string[]).reverse();
    expect(generateShop(reversed, { registry: reg }).lockContent.equals(generateShop(m, { registry: reg }).lockContent)).toBe(true);
  });

  it("does not use clock, randomness or env in the generation path", () => {
    const offenders: string[] = [];
    for (const pkg of ["manifest", "registry", "recommender", "docs-gen", "taskplan", "generator-core"]) {
      const src = join(FACTORY_ROOT, "packages", pkg, "src");
      for (const f of readdirSync(src, { recursive: true }) as string[]) {
        if (!/\.ts$/.test(f) || /\.test\.ts$/.test(f)) continue;
        const code = readFileSync(join(src, f), "utf8");
        if (/Date\.now|new Date\(|Math\.random|randomUUID|process\.env|fetch\(/.test(code)) offenders.push(`${pkg}/${f}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe("write + verify", () => {
  it("verify passes on a fresh shop and reports an edited generated file", () => {
    const dir = tmp();
    writeShop(generateShop(raw("juice-press.yaml"), { registry: reg }), dir);
    expect(verifyShop(dir)).toMatchObject({ ok: true, problems: [] });

    appendFileSync(join(dir, "storefront/app/lib/shop.config.ts"), "// hand edit\n");
    const report = verifyShop(dir);
    expect(report.ok).toBe(false);
    expect(report.problems).toEqual([{ path: "storefront/app/lib/shop.config.ts", kind: "modified" }]);
  });

  it("verify ignores user-owned files and reports deleted generated files", () => {
    const dir = tmp();
    writeShop(generateShop(raw("juice-press.yaml"), { registry: reg }), dir);
    writeFileSync(join(dir, "storefront/app/overrides/components.ts"), "export const overrides = {};\n");
    expect(verifyShop(dir).ok).toBe(true);
    rmSync(join(dir, "docs/01-prd.md"));
    expect(verifyShop(dir).problems).toEqual([{ path: "docs/01-prd.md", kind: "missing" }]);
  });

  it("--force overwrites generated files but never user-owned ones", () => {
    const dir = tmp();
    const result = generateShop(raw("juice-press.yaml"), { registry: reg });
    writeShop(result, dir);
    const userFile = join(dir, "storefront/app/overrides/components.ts");
    writeFileSync(userFile, "// mine\n");
    writeFileSync(join(dir, "docs/00-brief.md"), "broken\n");
    expect(() => writeShop(result, dir)).toThrow(GenerateError);
    const report = writeShop(result, dir, { force: true });
    expect(report.keptUser).toEqual(["backend/config/product-mapping.json", "backend/config/shipping.json", "docs/notes/README.md", "storefront/app/overrides/components.ts"]);
    expect(readFileSync(userFile, "utf8")).toBe("// mine\n");
    expect(verifyShop(dir).ok).toBe(true);
  });

  it("refuses to write into a non-empty directory that is not a shop", () => {
    const dir = tmp();
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "something.txt"), "x");
    expect(() => writeShop(generateShop(raw("juice-press.yaml"), { registry: reg }), dir, { force: true })).toThrow(/nie zawiera ecomm.lock.json/);
  });

  it("removes generated files that left the plan on regeneration", () => {
    const dir = tmp();
    const result = generateShop(raw("juice-press.yaml"), { registry: reg });
    writeShop(result, dir);
    const lock = JSON.parse(readFileSync(join(dir, "ecomm.lock.json"), "utf8")) as { files: { path: string; sha256: string; owner: string }[] };
    lock.files.push({ path: "docs/99-old.md", sha256: "0", owner: "generated" });
    writeFileSync(join(dir, "ecomm.lock.json"), JSON.stringify(lock));
    writeFileSync(join(dir, "docs/99-old.md"), "old\n");
    expect(writeShop(result, dir, { force: true }).removed).toEqual(["docs/99-old.md"]);
    expect(existsSync(join(dir, "docs/99-old.md"))).toBe(false);
  });
});

describe("generation errors", () => {
  it("refuses out-of-scope niches", () => {
    expect(() => generateShop(raw("alcohol-wine.yaml"), { registry: reg })).toThrow(/poza zakresem fabryki — wymaga analizy prawnej/);
  });

  it("refuses unknown modules", () => {
    const m = raw("juice-press.yaml");
    m["features"] = ["payment.przelewy24", "payment.bitcoin"];
    expect(() => generateShop(m, { registry: reg })).toThrow(/Nieznany moduł „payment.bitcoin”/);
  });

  it("refuses presets without an implementation in the template", () => {
    const r = structuredClone(reg);
    r.templates[0]!.presets.push({ ...r.templates[0]!.presets[0]!, id: "ghost-preset" });
    const m = raw("juice-press.yaml");
    (m["template"] as Record<string, unknown>)["preset"] = "ghost-preset";
    expect(() => generateShop(m, { registry: r })).toThrow(/nie ma jeszcze implementacji/);
  });
});
