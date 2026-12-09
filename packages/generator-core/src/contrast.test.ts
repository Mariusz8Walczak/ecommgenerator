// @vitest-environment node
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseYaml } from "@ecomm/manifest";
import { FACTORY_ROOT } from "@ecomm/registry";
import { brandColorTokens, checkContrast, contrastRatio, formatContrastFailures, parseTokenCss } from "./contrast.js";
import { GenerateError, resolveShop } from "./index.js";

const FIXTURES = join(FACTORY_ROOT, "fixtures/manifests");
const ATELIER = join(FACTORY_ROOT, "templates/atelier/src");
const raw = (name: string) => parseYaml(readFileSync(join(FIXTURES, name), "utf8")) as Record<string, unknown>;
const base = parseTokenCss(readFileSync(join(ATELIER, "tokens/base.css"), "utf8"), "base");

describe("brand token contrast (FR-015-14)", () => {
  it("computes WCAG ratios", () => {
    expect(contrastRatio("#000", "#fff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#777777", "#ffffff")).toBeCloseTo(4.48, 2);
  });

  it("parses only the top-level declarations of a token stylesheet", () => {
    const t = parseTokenCss(':root[data-preset="x"] {\n  --color-bg: #FFF; /* c */\n  --a: var(--color-bg);\n}\n@media (x) { :root { --color-bg: #000; } }', "preset");
    expect(t["--color-bg"]?.value).toBe("#FFF");
    expect(t["--a"]?.value).toBe("var(--color-bg)");
  });

  it.each(readdirSync(join(ATELIER, "presets"), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name))("preset %s passes on its own tokens", (id) => {
    const failures = checkContrast({ ...base, ...parseTokenCss(readFileSync(join(ATELIER, "presets", id, "tokens.css"), "utf8"), "preset") });
    expect(failures.map((f) => `${f.pair.fg} on ${f.pair.bg}`)).toEqual([]);
  });

  it.each(readdirSync(FIXTURES).filter((f) => f.endsWith(".yaml")))("fixture %s has no contrast failure", (name) => {
    // Some fixtures are rejected on purpose for other reasons (out-of-scope niche, draft): only the contrast rule matters here.
    try {
      resolveShop(raw(name));
    } catch (e) {
      expect((e as Error).message).not.toContain("FR-015-14");
    }
  });

  it("rejects a manifest whose brand colour fails, naming the pair and its source", () => {
    const m = raw("showcase-electronics.yaml");
    (m["brand"] as { colors: Record<string, string> }).colors = { primary: "#9CA3AF", accent: "#22D3EE" };
    let error: unknown;
    try {
      resolveShop(m);
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(GenerateError);
    const msg = (error as Error).message;
    expect(msg).toContain("brand.colors.primary #9ca3af na --color-bg #f6f7f9 (preset circuit-spec)");
    expect(msg).toMatch(/2\.\d\d:1, wymagane 4\.5:1/);
  });

  it("a light accent is fine: only its derived label colour is rendered on it", () => {
    const failures = checkContrast({ ...base, ...brandColorTokens({ primary: "#0F172A", accent: "#F59E0B" }) });
    expect(failures).toEqual([]);
    expect(brandColorTokens({ accent: "#F59E0B" })["--color-on-accent"]?.value).toBe("#111111");
  });

  it("formats every failing pair on its own line", () => {
    const failures = checkContrast({ ...base, "--color-text-muted": { value: "#bbbbbb", source: "preset" } });
    expect(failures.length).toBe(2);
    expect(formatContrastFailures(failures, "p").split("\n").filter((l) => l.startsWith("  - "))).toHaveLength(2);
  });
});
