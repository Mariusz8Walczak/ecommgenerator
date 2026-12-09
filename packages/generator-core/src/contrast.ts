/**
 * Colour contrast of the storefront tokens (FR-015-14, WCAG 1.4.3 / 1.4.11). Pure: no fs, no env.
 *
 * The effective tokens of a shop are: template base tokens (templates/<id>/src/tokens/base.css) <- preset tokens
 * (presets/<id>/tokens.css) <- brand tokens from the manifest (brand.colors, see brandTokensCss). Every pair the template
 * actually renders is checked; text needs 4.5:1, focus ring / UI state needs 3:1.
 */

export type ColorSource = "base" | "preset" | "brand" | "derived";

export interface TokenValue {
  value: string;
  source: ColorSource;
  /** Manifest path for brand tokens ("brand.colors.accent"), or what it was derived from. */
  from?: string;
}

export type Tokens = Record<string, TokenValue>;

export interface ContrastPair {
  fg: string;
  bg: string;
  min: 4.5 | 3;
  /** Where the template renders this pair (shown in the error). */
  usage: string;
}

export interface ContrastFailure {
  pair: ContrastPair;
  fg: TokenValue;
  bg: TokenValue;
  ratio: number;
}

/**
 * Colour pairs the atelier template renders. Keep in sync with the CSS: a new foreground/background combination of
 * tokens in templates/atelier must be added here. Accent is never used as text or a meaningful graphic on the page
 * background (only as a fill under --color-on-accent), so accent-on-bg is deliberately not a pair.
 */
export const CONTRAST_PAIRS: readonly ContrastPair[] = [
  { fg: "--color-text", bg: "--color-bg", min: 4.5, usage: "body text" },
  { fg: "--color-text-muted", bg: "--color-bg", min: 4.5, usage: "secondary text (breadcrumbs, prices, notes)" },
  { fg: "--color-text-muted", bg: "--color-surface", min: 4.5, usage: "secondary text on surface (footer, newsletter, cart summary)" },
  { fg: "--color-text", bg: "--color-surface", min: 4.5, usage: "text on surface (footer, testimonials)" },
  { fg: "--color-on-primary", bg: "--color-primary", min: 4.5, usage: "button label, announcement bar, badge" },
  { fg: "--color-primary", bg: "--color-bg", min: 4.5, usage: "outline button label and links in primary colour" },
  { fg: "--color-on-accent", bg: "--color-accent", min: 4.5, usage: "button hover, badge, cart counter, accent promo banner" },
  { fg: "--color-sale", bg: "--color-bg", min: 4.5, usage: "sale price and error messages" },
  { fg: "--color-focus", bg: "--color-bg", min: 3, usage: "focus ring (non-text contrast)" },
];

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

export function expandHex(hex: string): string {
  return hex.length === 4 ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`.toLowerCase() : hex.toLowerCase();
}

function luminance(hex: string): number {
  const h = expandHex(hex);
  const ch = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!;
}

/** WCAG 2.x contrast ratio of two hex colours (#rgb or #rrggbb). */
export function contrastRatio(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (l1 + 0.05) / (l2 + 0.05);
}

/** Text colour on a brand colour: white or near-black, whichever has the higher WCAG contrast. */
export function onColor(bg: string): string {
  return contrastRatio(bg, "#ffffff") >= contrastRatio(bg, "#111111") ? "#ffffff" : "#111111";
}

/**
 * Custom properties declared directly in the first rule block of a token stylesheet (`:root { ... }` or
 * `:root[data-preset="x"] { ... }`). Nested at-rules (reduced motion etc.) are ignored.
 */
export function parseTokenCss(css: string, source: ColorSource): Tokens {
  const noComments = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const open = noComments.indexOf("{");
  if (open < 0) return {};
  const close = noComments.indexOf("}", open);
  const block = noComments.slice(open + 1, close < 0 ? undefined : close);
  const out: Tokens = {};
  for (const m of block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) out[m[1]!] = { value: m[2]!.trim(), source };
  return out;
}

const known = (v: unknown): v is string => typeof v === "string" && v !== "unknown" && v.length > 0;

/** Brand colour tokens exactly as brandTokensCss writes them (primary/accent + the derived text colour on each). */
export function brandColorTokens(colors: { primary?: string; accent?: string } | undefined): Tokens {
  const out: Tokens = {};
  for (const name of ["primary", "accent"] as const) {
    const v = colors?.[name];
    if (!known(v)) continue;
    const c = expandHex(v);
    out[`--color-${name}`] = { value: c, source: "brand", from: `brand.colors.${name}` };
    if (HEX.test(c)) out[`--color-on-${name}`] = { value: onColor(c), source: "derived", from: `brand.colors.${name}` };
  }
  return out;
}

/** Follows `var(--x)` references; returns a lower-case 6-digit hex or undefined for anything else (rgb(), gradients). */
function resolveHex(tokens: Tokens, name: string, seen = new Set<string>()): TokenValue | undefined {
  const t = tokens[name];
  if (!t || seen.has(name)) return undefined;
  seen.add(name);
  const ref = /^var\((--[\w-]+)(?:\s*,[^)]*)?\)$/.exec(t.value);
  if (ref) return resolveHex(tokens, ref[1]!, seen);
  return HEX.test(t.value) ? { ...t, value: expandHex(t.value) } : undefined;
}

/** Every template colour pair below its minimum. Pairs with a non-hex token (e.g. rgb()) are skipped. */
export function checkContrast(tokens: Tokens, pairs: readonly ContrastPair[] = CONTRAST_PAIRS): ContrastFailure[] {
  const failures: ContrastFailure[] = [];
  for (const pair of pairs) {
    const fg = resolveHex(tokens, pair.fg);
    const bg = resolveHex(tokens, pair.bg);
    if (!fg || !bg) continue;
    const ratio = contrastRatio(fg.value, bg.value);
    // Rounded down to 2 decimals, so 4.499 never passes as "4.50".
    if (Math.floor(ratio * 100) / 100 < pair.min) failures.push({ pair, fg, bg, ratio });
  }
  return failures;
}

function describe(name: string, t: TokenValue, preset: string): string {
  switch (t.source) {
    case "brand":
      return `${t.from} ${t.value}`;
    case "derived":
      return `${name} ${t.value} (dobrany automatycznie do ${t.from})`;
    case "preset":
      return `${name} ${t.value} (preset ${preset})`;
    default:
      return `${name} ${t.value} (tokeny bazowe szablonu)`;
  }
}

/** One line per failing pair, naming both colours and where they come from (Polish: user-facing CLI message). */
export function formatContrastFailures(failures: ContrastFailure[], preset: string): string {
  const lines = failures.map(
    (f) =>
      `  - ${describe(f.pair.fg, f.fg, preset)} na ${describe(f.pair.bg, f.bg, preset)}: ${(Math.floor(f.ratio * 100) / 100).toFixed(2)}:1, wymagane ${f.pair.min}:1 (${f.pair.usage})`,
  );
  return `Kontrast kolorów poniżej WCAG 2.2 AA (FR-015-14):\n${lines.join("\n")}\nZmień kolory marki w manifeście (brand.colors) albo tokeny presetu.`;
}
