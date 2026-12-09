import { toMinor } from "./money.ts";
import type { ProductDraft, VariantDraft } from "./products.ts";

/**
 * CSV -> ProductDraft mapping. Same mapping file format as the factory's WooCommerce importer
 * (config/product-mapping.json, owner: user). Pure function, unit tested.
 */
export interface ProductMapping {
  delimiter?: string;
  decimalComma?: boolean;
  listSeparator?: string;
  categoryPathSeparator?: string;
  columns: Partial<Record<MappedField, string>>;
  attributes?: { column: string; name: string; variation: boolean }[];
}

export type MappedField =
  | "sku" | "parent_sku" | "name" | "slug" | "description" | "short_description" | "regular_price" | "sale_price"
  | "categories" | "images" | "image_alt" | "stock" | "tax_class" | "deposit" | "weight";

export interface ImportResult {
  drafts: ProductDraft[];
  warnings: string[];
}

const PL: Record<string, string> = { ą: "a", ć: "c", ę: "e", ł: "l", ń: "n", ó: "o", ś: "s", ź: "z", ż: "z" };

/** Deterministic handle: Polish letters transliterated, everything else non-alphanumeric -> "-". */
export function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[ąćęłńóśźż]/g, (c) => PL[c] ?? c)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Plain-text description -> HTML paragraphs; text that already contains HTML tags is kept as is. */
export function toHtml(s: string): string {
  if (!s) return "";
  if (/<[a-z][\s\S]*>/i.test(s)) return s;
  return s
    .split(/\n{2,}/)
    .map((p) => `<p>${escapeHtml(p.trim()).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

export function rowsToDrafts(rows: Record<string, string>[], mapping: ProductMapping): ImportResult {
  const col = mapping.columns;
  const listSep = mapping.listSeparator ?? "|";
  const pathSep = mapping.categoryPathSeparator ?? ">";
  const attrs = mapping.attributes ?? [];
  const varAttrs = attrs.filter((a) => a.variation);
  const warnings: string[] = [];
  const get = (r: Record<string, string>, f: MappedField) => (col[f] ? (r[col[f]!] ?? "").trim() : "");
  const money = (s: string): number | null => (s === "" ? null : toMinor(mapping.decimalComma === false ? s : s.replace(",", ".")));
  const num = (s: string): number | null => (s === "" ? null : Number((mapping.decimalComma === false ? s : s.replace(",", ".")).trim()));

  if (!col.sku || !col.name) throw new Error("product-mapping: columns.sku and columns.name are required");
  const children = new Map<string, Record<string, string>[]>();
  const parents: Record<string, string>[] = [];
  for (const r of rows) {
    const sku = get(r, "sku");
    if (!sku) {
      warnings.push(`row without SKU skipped (${get(r, "name") || "?"})`);
      continue;
    }
    const parent = get(r, "parent_sku");
    if (parent) children.set(parent, [...(children.get(parent) ?? []), r]);
    else parents.push(r);
  }
  const known = new Set(parents.map((r) => get(r, "sku")));
  for (const p of children.keys()) if (!known.has(p)) warnings.push(`variants of unknown parent SKU ${p} skipped`);

  const variantOf = (r: Record<string, string>, opts: Record<string, string>): VariantDraft | null => {
    const sku = get(r, "sku");
    const regular = money(get(r, "regular_price"));
    const sale = money(get(r, "sale_price"));
    if (regular === null && sale === null) {
      warnings.push(`${sku}: no price, skipped`);
      return null;
    }
    const onSale = sale !== null && regular !== null && sale < regular;
    const stock = num(get(r, "stock"));
    const weightKg = num(get(r, "weight"));
    const deposit = money(get(r, "deposit"));
    const v: VariantDraft = {
      sku,
      price: onSale ? sale! : (sale ?? regular)!,
      compareAtPrice: onSale ? regular : null,
      options: opts,
      taxable: get(r, "tax_class") !== "zero-rate",
      deposit: deposit && deposit > 0 ? deposit : null,
    };
    if (col.stock) v.stock = stock === null || !Number.isFinite(stock) ? null : Math.max(0, Math.trunc(stock));
    if (col.weight && weightKg !== null && Number.isFinite(weightKg)) v.weightGrams = Math.round(weightKg * 1000);
    return v;
  };

  const drafts: ProductDraft[] = [];
  const handles = new Set<string>();
  for (const r of parents) {
    const sku = get(r, "sku");
    const title = get(r, "name");
    const handle = slugify(get(r, "slug") || title);
    if (!handle) {
      warnings.push(`${sku}: empty handle, skipped`);
      continue;
    }
    if (handles.has(handle)) {
      warnings.push(`${sku}: duplicate handle ${handle}, skipped`);
      continue;
    }
    const kids = children.get(sku) ?? [];
    const options: { name: string; values: string[] }[] = [];
    const variants: VariantDraft[] = [];
    if (kids.length) {
      for (const a of varAttrs) {
        const values = [...new Set(kids.map((k) => (k[a.column] ?? "").trim()).filter(Boolean))];
        if (values.length) options.push({ name: a.name, values });
      }
      if (!options.length) {
        warnings.push(`${sku}: variants without variation attribute values - option "Wariant" = SKU`);
        options.push({ name: "Wariant", values: kids.map((k) => get(k, "sku")) });
      }
      for (const k of kids) {
        const opts: Record<string, string> = {};
        for (const o of options) opts[o.name] = o.name === "Wariant" && !varAttrs.some((a) => a.name === "Wariant") ? get(k, "sku") : (k[varAttrs.find((a) => a.name === o.name)!.column] ?? "").trim();
        if (options.some((o) => !opts[o.name])) {
          warnings.push(`${get(k, "sku")}: missing option value, skipped`);
          continue;
        }
        const v = variantOf(k, opts);
        if (v) variants.push(v);
      }
    } else {
      const v = variantOf(r, {});
      if (v) variants.push(v);
    }
    if (!variants.length) {
      warnings.push(`${sku}: no importable variants, skipped`);
      continue;
    }
    const combos = new Set(variants.map((v) => JSON.stringify(options.map((o) => v.options[o.name]))));
    if (combos.size !== variants.length) {
      warnings.push(`${sku}: two variants with the same option values, skipped`);
      continue;
    }
    const tags: string[] = [];
    for (const a of attrs.filter((x) => !x.variation)) {
      for (const val of (r[a.column] ?? "").split(listSep).map((s) => s.trim()).filter(Boolean)) tags.push(`${a.name}: ${val}`);
    }
    const collections = get(r, "categories")
      .split(listSep)
      .map((p) => p.split(pathSep).map((s) => s.trim()).filter(Boolean))
      .filter((path) => path.length)
      .map((path) => ({ handle: slugify(path.join(" ")), title: path[path.length - 1]! }));
    // Every image needs alt text (accessibility, PRD-012 FR-012-10): images without alt are not imported.
    const alts = get(r, "image_alt").split(listSep).map((s) => s.trim());
    const images: { url: string; alt: string }[] = [];
    get(r, "images")
      .split(listSep)
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((url, i) => {
        if (!/^https?:\/\//.test(url)) warnings.push(`${sku}: image ${url} is not a public http(s) URL, skipped`);
        else if (!alts[i]) warnings.push(`${sku}: image ${url} has no alt text (column ${col.image_alt ?? "image_alt"}), skipped`);
        else images.push({ url, alt: alts[i]! });
      });
    const description = get(r, "description");
    handles.add(handle);
    drafts.push({
      handle,
      title,
      descriptionHtml: toHtml(description),
      tags: [...new Set(tags)].sort(),
      status: "ACTIVE",
      options,
      variants,
      collections: [...new Map(collections.map((c) => [c.handle, c])).values()],
      ...(images.length ? { images } : {}),
    });
  }
  return { drafts, warnings };
}
