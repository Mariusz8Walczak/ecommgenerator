import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync, rmdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseYaml, type Manifest } from "@ecomm/manifest";
import { RECOMMENDER_VERSION } from "@ecomm/recommender";
import { contrastFailuresFor, GenerateError, resolveShop, type GenerateOptions, type ShopContext } from "./context.js";
import { normalizeContent, sha256, text } from "./fsutil.js";
import { plan, render, type Owner, type PlanEntry, type RenderedFile } from "./plan.js";
import { adapterFor, GENERATOR_VERSION, LOCK_FILE, MANIFEST_FILE } from "./version.js";

export { contrastFailuresFor, GenerateError, resolveShop, plan, render, GENERATOR_VERSION, LOCK_FILE, MANIFEST_FILE, adapterFor };
export type { GenerateOptions, ShopContext, PlanEntry, RenderedFile, Owner };
export { primaryMarket, contrastRatio, onColor } from "./storefront.js";
export { CONTRAST_PAIRS, brandColorTokens, checkContrast, formatContrastFailures, parseTokenCss, type ContrastFailure, type ContrastPair, type Tokens } from "./contrast.js";

export interface LockFile {
  lockVersion: 1;
  generatorVersion: string;
  registryVersion: string;
  recommenderVersion: string;
  manifestHash: string;
  adapter: { id: string; version: string };
  platform: string;
  template: { id: string; version: string; preset: string };
  /** Compliance profiles (market) and product categories selected from the manifest (PRD-014, FR-014-02). */
  compliance: { profiles: { id: string; countries: string[] }[]; categories: string[] };
  files: { path: string; sha256: string; owner: Owner }[];
}

export interface GenerateResult {
  ctx: ShopContext;
  files: RenderedFile[];
  lock: LockFile;
  lockContent: Buffer;
}

/** FR-003-06: versions + hashes, files sorted by path. The lock itself is not listed. */
export function buildLock(ctx: ShopContext, files: RenderedFile[]): LockFile {
  return {
    lockVersion: 1,
    generatorVersion: GENERATOR_VERSION,
    registryVersion: ctx.registry.registryVersion,
    recommenderVersion: RECOMMENDER_VERSION,
    manifestHash: ctx.manifestHash,
    adapter: adapterFor(ctx.platform.id),
    platform: ctx.platform.id,
    template: { id: ctx.template.id, version: ctx.template.version, preset: ctx.preset.id },
    compliance: { profiles: ctx.compliance.profiles.map((p) => ({ id: p.id, countries: p.countries })), categories: ctx.compliance.categories.map((c) => c.id) },
    files: files.map((f) => ({ path: f.path, sha256: f.sha256, owner: f.owner })),
  };
}

/** Pure in-memory generation: manifest (raw object) -> files + lock. */
export function generateShop(rawManifest: unknown, opts: GenerateOptions = {}): GenerateResult {
  const ctx = resolveShop(rawManifest, opts);
  const files = render(ctx, plan(ctx));
  const lock = buildLock(ctx, files);
  return { ctx, files, lock, lockContent: text(JSON.stringify(lock, null, 2)) };
}

export function generateFromFile(manifestPath: string, opts: GenerateOptions = {}): GenerateResult {
  return generateShop(parseYaml(readFileSync(manifestPath, "utf8")), opts);
}

export function readLock(dir: string): LockFile | undefined {
  const p = join(dir, LOCK_FILE);
  if (!existsSync(p)) return undefined;
  return JSON.parse(readFileSync(p, "utf8")) as LockFile;
}

export interface WriteReport {
  written: string[];
  keptUser: string[];
  removed: string[];
}

function isEmptyDir(dir: string): boolean {
  return !existsSync(dir) || readdirSync(dir).length === 0;
}

function removeEmptyParents(dir: string, root: string): void {
  let d = dir;
  while (d.length > root.length && existsSync(d) && readdirSync(d).length === 0) {
    rmdirSync(d);
    d = dirname(d);
  }
}

/**
 * write (FR-003-05): sorted order, exact bytes (LF, UTF-8 w/o BOM). Into a non-empty directory only with
 * `force` and an existing ecomm.lock.json: then generated files are overwritten, user-owned files are
 * written only when missing, and generated files that left the plan are removed.
 */
export function writeShop(result: GenerateResult, outDir: string, opts: { force?: boolean } = {}): WriteReport {
  const report: WriteReport = { written: [], keptUser: [], removed: [] };
  const previous = readLock(outDir);
  if (!isEmptyDir(outDir)) {
    if (!previous) throw new GenerateError(`Katalog ${outDir} nie jest pusty i nie zawiera ${LOCK_FILE} — nie zapisuję (to nie jest repo sklepu).`);
    if (!opts.force) throw new GenerateError(`Sklep w ${outDir} już istnieje. Użyj --force, żeby nadpisać pliki generowane (pliki użytkownika zostaną nietknięte).`);
  }
  mkdirSync(outDir, { recursive: true });
  for (const f of result.files) {
    const abs = join(outDir, ...f.path.split("/"));
    if (f.owner === "user" && existsSync(abs)) {
      report.keptUser.push(f.path);
      continue;
    }
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, f.content);
    report.written.push(f.path);
  }
  if (previous) {
    const planned = new Set(result.files.map((f) => f.path));
    for (const old of previous.files) {
      if (old.owner !== "generated" || planned.has(old.path)) continue;
      const abs = join(outDir, ...old.path.split("/"));
      if (existsSync(abs)) {
        rmSync(abs);
        removeEmptyParents(dirname(abs), outDir);
        report.removed.push(old.path);
      }
    }
  }
  writeFileSync(join(outDir, LOCK_FILE), result.lockContent);
  return report;
}

export interface VerifyProblem {
  path: string;
  kind: "modified" | "missing" | "stale" | "lock-mismatch" | "version-mismatch";
  detail?: string;
}

export interface VerifyReport {
  ok: boolean;
  problems: VerifyProblem[];
  checked: number;
}

/**
 * verify (FR-003-07): regenerate from the shop's own ecomm.manifest.yaml (in memory - the fresh output
 * is never written) and compare SHA-256 of every `generated` file and of the lock. User files are skipped.
 */
export function verifyShop(dir: string, opts: GenerateOptions = {}): VerifyReport {
  const problems: VerifyProblem[] = [];
  const lock = readLock(dir);
  if (!lock) return { ok: false, checked: 0, problems: [{ path: LOCK_FILE, kind: "missing" }] };
  if (lock.generatorVersion !== GENERATOR_VERSION) {
    problems.push({ path: LOCK_FILE, kind: "version-mismatch", detail: `sklep wygenerowany wersją ${lock.generatorVersion}, lokalny generator ${GENERATOR_VERSION} — użyj fabryki w wersji z locka` });
  }
  const manifestPath = join(dir, MANIFEST_FILE);
  if (!existsSync(manifestPath)) return { ok: false, checked: 0, problems: [...problems, { path: MANIFEST_FILE, kind: "missing" }] };
  const fresh = generateFromFile(manifestPath, opts);
  let checked = 0;
  for (const f of fresh.files) {
    if (f.owner !== "generated") continue;
    checked += 1;
    const abs = join(dir, ...f.path.split("/"));
    if (!existsSync(abs)) {
      problems.push({ path: f.path, kind: "missing" });
      continue;
    }
    // Raw bytes: a CRLF checkout of a generated file is a difference too (the lock hashes LF bytes).
    if (sha256(readFileSync(abs)) !== f.sha256) problems.push({ path: f.path, kind: "modified" });
  }
  const planned = new Set(fresh.files.map((f) => f.path));
  for (const old of lock.files) {
    if (old.owner === "generated" && !planned.has(old.path) && existsSync(join(dir, ...old.path.split("/")))) problems.push({ path: old.path, kind: "stale" });
  }
  const onDiskLock = normalizeContent(readFileSync(join(dir, LOCK_FILE)));
  if (sha256(onDiskLock) !== sha256(fresh.lockContent)) problems.push({ path: LOCK_FILE, kind: "lock-mismatch", detail: "lock nie odpowiada regeneracji (zmieniony manifest, rejestr lub szablony?)" });
  return { ok: problems.length === 0, problems, checked };
}

export type { Manifest };
