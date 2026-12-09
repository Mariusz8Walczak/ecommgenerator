// @vitest-environment node
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  canonicalize,
  findUnknowns,
  hashManifest,
  manifestJsonSchema,
  manifestJsonSchemaText,
  parseYaml,
  stringifyManifest,
  validateManifest,
  type Manifest,
} from "./index.js";

const ROOT = join(import.meta.dirname, "../../..");
const FIXTURES = join(ROOT, "fixtures/manifests");
const load = (name: string) => parseYaml(readFileSync(join(FIXTURES, name), "utf8")) as Record<string, unknown>;

function minimal(): Record<string, unknown> {
  return {
    schemaVersion: 1,
    project: { slug: "test-shop", name: "Test", client: { legalName: "unknown", nip: "unknown", address: "unknown" }, owner: "unknown", goal: "Test." },
    catalog: {
      productTypes: ["physical"],
      categories: [{ name: "A" }],
      skuCount: "<50",
      variants: { enabled: false },
      pricing: { display: "gross", vatRates: [23], perCustomer: false, b2bPriceLists: false },
      productData: { source: "manual", sampleFile: "unknown" },
    },
    market: { segments: ["b2c"], countries: ["PL"], languages: ["pl"], currencies: ["PLN"] },
    brand: { logo: "unknown", colors: { primary: "unknown" } },
    legal: { terms: "unknown", privacyPolicy: "unknown", returns: "unknown", omnibus: true, consentMode: true },
    integrations: { analytics: {}, email: "unknown" },
    infra: { domain: "unknown" },
  };
}

const issuesOf = (raw: unknown) => {
  const r = validateManifest(raw);
  if (r.ok) throw new Error("expected validation to fail");
  return r.issues;
};

/** Deterministic PRNG (mulberry32) for the permutation test. */
function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(arr: T[], rand: () => number): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

const SET_PATHS = ["catalog.productTypes", "catalog.variants.attributes", "catalog.pricing.vatRates", "market.segments", "market.countries", "market.languages", "market.currencies", "features", "currentSite.migrate", "brand.tone", "template.pages", "infra.environments"];

function permute(value: unknown, rand: () => number, path = ""): unknown {
  if (Array.isArray(value)) {
    const items = value.map((v) => permute(v, rand, path));
    return SET_PATHS.includes(path) ? shuffle(items, rand) : items;
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const k of shuffle(Object.keys(value), rand)) out[k] = permute((value as Record<string, unknown>)[k], rand, path ? `${path}.${k}` : k);
    return out;
  }
  return value;
}

describe("manifest fixtures", () => {
  const files = readdirSync(FIXTURES).filter((f) => f.endsWith(".yaml")).sort();
  it.each(files)("%s validates", (f) => {
    const r = validateManifest(load(f));
    expect(r.ok ? [] : r.issues).toEqual([]);
  });
});

describe("validation", () => {
  it("accepts the minimal manifest and fills defaults in canonicalize", () => {
    const m = canonicalize(minimal());
    expect(m.template).toMatchObject({ choice: "auto", preset: "auto" });
    expect(m.platform).toEqual({ choice: "auto", constraints: [] });
    expect(m.delivery.phases).toEqual(["discovery", "setup", "catalog", "checkout", "content", "qa", "launch"]);
    expect(m.delivery.taskManager).toEqual({ projectSlug: "test-shop" });
    expect(m.catalog.niche).toBe("unknown");
  });

  it("rejects a bad slug with a Polish message and a path", () => {
    const raw = minimal();
    (raw["project"] as Record<string, unknown>)["slug"] = "Zły slug!";
    expect(issuesOf(raw)).toEqual([{ path: "project.slug", message: "Dozwolone tylko a-z, 0-9 i myślnik" }]);
  });

  it("rejects unknown keys (typos)", () => {
    const raw = minimal();
    (raw["catalog"] as Record<string, unknown>)["skuCuont"] = "<50";
    expect(issuesOf(raw)[0]!.path).toBe("catalog");
    expect(issuesOf(raw)[0]!.message).toMatch(/Nierozpoznane klucze/);
  });

  it("reports the nested path of list items", () => {
    const raw = minimal();
    (raw["market"] as Record<string, unknown>)["currencies"] = ["PLN", "EURO"];
    expect(issuesOf(raw)[0]!.path).toBe("market.currencies[1]");
  });

  it("allows unknown in required choice fields", () => {
    const raw = minimal();
    (raw["catalog"] as Record<string, unknown>)["skuCount"] = "unknown";
    expect(validateManifest(raw).ok).toBe(true);
  });

  it("rejects secret-like values and accepts secretRef", () => {
    const raw = minimal();
    raw["integrations"] = { analytics: { ga4: "ck_3f9a8b7c6d5e4f3a2b1c0d9e8f7a6b5c4d3e2f1a" }, email: "unknown" };
    expect(issuesOf(raw)).toEqual([{ path: "integrations.analytics.ga4", message: expect.stringMatching(/secretRef/) as unknown as string }]);
    raw["integrations"] = { analytics: { ga4: { secretRef: "GA4_SECRET" } }, email: "unknown" };
    expect(validateManifest(raw).ok).toBe(true);
  });

  it("rejects newer schema versions", () => {
    expect(issuesOf({ ...minimal(), schemaVersion: 2 })[0]!.path).toBe("schemaVersion");
  });

  it("rejects duplicate YAML keys", () => {
    expect(() => parseYaml("a: 1\na: 2\n")).toThrow(/YAML/);
  });

  it("keeps dates as strings (YAML core schema)", () => {
    const m = canonicalize(load("example-draft.yaml"));
    expect(m.project.startDate).toBe("2026-12-08");
  });
});

describe("canonicalize", () => {
  it("normalizes case, sorts and dedupes sets, keeps ordered lists", () => {
    const raw = minimal();
    raw["market"] = { segments: ["b2c", "b2b", "b2c"], countries: ["pl", "de"], languages: ["PL"], currencies: ["eur", "pln"] };
    (raw["catalog"] as Record<string, unknown>)["categories"] = [{ name: "Zeta" }, { name: "Alfa" }];
    raw["features"] = ["payment.przelewy24", "catalog.filters"];
    const m = canonicalize(raw);
    expect(m.market).toEqual({ segments: ["b2b", "b2c"], countries: ["DE", "PL"], languages: ["pl"], currencies: ["EUR", "PLN"] });
    expect(m.catalog.categories.map((c) => c.name)).toEqual(["Zeta", "Alfa"]);
    expect(m.features).toEqual(["catalog.filters", "payment.przelewy24"]);
  });

  it("trims strings and applies NFC", () => {
    const raw = minimal();
    (raw["project"] as Record<string, unknown>)["name"] = "  Zabawki Łódź́  ";
    expect(canonicalize(raw).project.name).toBe("Zabawki Łódź́".normalize("NFC"));
  });

  it("is idempotent, also through YAML", () => {
    for (const f of readdirSync(FIXTURES).filter((x) => x.endsWith(".yaml"))) {
      const once = canonicalize(load(f));
      const twice = canonicalize(once);
      expect(twice).toEqual(once);
      const viaYaml = canonicalize(parseYaml(stringifyManifest(once)));
      expect(stringifyManifest(viaYaml)).toBe(stringifyManifest(once));
      expect(hashManifest(viaYaml)).toBe(hashManifest(once));
    }
  });

  it("gives the same hash for 50 seeded permutations of keys and set lists", () => {
    const base = load("example-draft.yaml");
    const expected = hashManifest(canonicalize(base));
    const rand = rng(20261208);
    for (let i = 0; i < 50; i++) expect(hashManifest(canonicalize(permute(base, rand)))).toBe(expected);
  });

  it("changes the hash when an ordered list changes", () => {
    const a = canonicalize(load("example-draft.yaml"));
    const b = structuredClone(a) as Manifest;
    b.catalog.categories.reverse();
    expect(hashManifest(canonicalize(b))).not.toBe(hashManifest(a));
  });
});

describe("open questions", () => {
  it("lists every unknown with a Polish label and wizard step", () => {
    const q = findUnknowns(canonicalize(load("example-draft.yaml")));
    expect(q).toContainEqual({ path: "project.client.nip", label: "NIP klienta", step: "A", level: "required" });
    expect(q).toContainEqual({ path: "currentSite.whatWorks", label: "Co działa w obecnym sklepie", step: "E", level: "required" });
    expect(new Set(q.map((x) => x.path)).size).toBe(q.length);
  });
});

describe("JSON Schema", () => {
  it("manifest.schema.json in the repo is up to date (pnpm schema:export)", () => {
    expect(readFileSync(join(ROOT, "manifest.schema.json"), "utf8")).toBe(manifestJsonSchemaText());
  });

  it("marks every array as set or ordered", () => {
    const missing: string[] = [];
    const walk = (node: unknown, path: string) => {
      if (!node || typeof node !== "object") return;
      const n = node as Record<string, unknown>;
      if (n["type"] === "array" && !n["x-list"]) missing.push(path);
      for (const [k, v] of Object.entries(n)) walk(v, `${path}/${k}`);
    };
    walk(manifestJsonSchema(), "#");
    expect(missing).toEqual([]);
  });
});
