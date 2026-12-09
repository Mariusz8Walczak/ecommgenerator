#!/usr/bin/env node
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";
import { Command } from "commander";
import { findUnknowns, hashManifest, manifestJsonSchemaText, ManifestValidationError, parseYaml, stringifyManifest, validateManifest } from "@ecomm/manifest";
import { DEFAULT_REGISTRY_DIR, FACTORY_ROOT, loadRegistry, RegistryError } from "@ecomm/registry";
import { applyRecommendation, recommend, selectCompliance, type RankingEntry } from "@ecomm/recommender";
import { contrastFailuresFor, formatContrastFailures, GenerateError, GENERATOR_VERSION, generateShop, MANIFEST_FILE, verifyShop, writeShop } from "@ecomm/generator-core";
import { publishPlan } from "./publish.js";
import { registerComplianceCheck } from "./compliance.js";

/**
 * `ecomm` CLI (PRD-003). The CLI is the only place that touches the environment (cwd, INIT_CWD,
 * ECOMM_SHOPS_DIR): it decides *where* to write, never *what*.
 */
const DEFAULT_SHOPS_DIR = process.env["ECOMM_SHOPS_DIR"] ?? "D:/projekty/ecomm-shops";

/** pnpm runs scripts from the repo root; resolve user paths against the directory the command was typed in. */
const userPath = (p: string) => (isAbsolute(p) ? p : resolve(process.env["INIT_CWD"] ?? process.cwd(), p));

function fail(e: unknown): never {
  if (e instanceof ManifestValidationError || e instanceof GenerateError || e instanceof RegistryError) console.error(`✖ ${e.message}`);
  else console.error(e);
  process.exit(1);
}

function loadManifest(file: string) {
  const r = validateManifest(parseYaml(readFileSync(userPath(file), "utf8")));
  if (!r.ok) throw new ManifestValidationError(r.issues);
  return r.manifest;
}

const sign = (n: number) => (n > 0 ? `+${n}` : String(n));

function printRanking(title: string, entries: (RankingEntry & { label?: string })[], chosen: string | null) {
  console.log(`\n${title}`);
  entries.forEach((e, i) => {
    const status = e.excluded ? "WYKLUCZONA" : e.id === chosen ? "← wybór" : "";
    console.log(`  ${i + 1}. ${e.id.padEnd(16)} ${String(e.score).padStart(3)} pkt  ${status}`);
    for (const r of e.matchedRules) console.log(`       ${r.exclude ? "✖ wyklucza" : `${sign(r.delta).padStart(3)} pkt `}  ${r.id}: ${r.reason}`);
  });
}

const program = new Command();
program.name("ecomm").description("Ecommgenerator — fabryka sklepów (manifest → repo sklepu)").version(GENERATOR_VERSION);

program
  .command("validate")
  .argument("<manifest>", "ścieżka do ecomm.manifest.yaml")
  .option("--print", "wypisz kanoniczny YAML")
  .option("--write", "zapisz kanoniczną postać z powrotem do pliku")
  .description("walidacja + kanonikalizacja manifestu")
  .action((file: string, opts: { print?: boolean; write?: boolean }) => {
    try {
      const m = loadManifest(file);
      // FR-015-14: brand colours must meet WCAG 2.2 AA on the template (and the preset, once chosen).
      const templateId = m.template.choice !== "auto" ? m.template.choice : (loadRegistry().templates[0]?.id ?? "atelier");
      const preset = m.template.preset !== "auto" ? m.template.preset : undefined;
      const contrast = contrastFailuresFor(FACTORY_ROOT, templateId, preset, m.brand.colors);
      if (contrast.length) throw new GenerateError(formatContrastFailures(contrast, preset ?? "(bazowe tokeny szablonu)"));
      const unknowns = findUnknowns(m);
      console.log(`✔ Manifest poprawny: ${m.project.slug} (schemaVersion ${m.schemaVersion})`);
      console.log(`  sha256: ${hashManifest(m)}`);
      console.log(`  otwarte pytania (unknown): ${unknowns.length}`);
      for (const q of unknowns) console.log(`    [${q.step}] ${q.label} — ${q.path}`);
      if (opts.print) process.stdout.write(stringifyManifest(m));
      if (opts.write) {
        writeFileSync(userPath(file), stringifyManifest(m));
        console.log(`  zapisano kanoniczną postać: ${file}`);
      }
    } catch (e) {
      fail(e);
    }
  });

program
  .command("recommend")
  .argument("<manifest>", "ścieżka do ecomm.manifest.yaml")
  .option("--json", "wynik jako JSON")
  .option("--apply", "zapisz decyzje (platforma, preset) do manifestu z decidedBy")
  .description("ranking platform i presetów z uzasadnieniem (reguły z registry/)")
  .action((file: string, opts: { json?: boolean; apply?: boolean }) => {
    try {
      const m = loadManifest(file);
      const reg = loadRegistry(DEFAULT_REGISTRY_DIR);
      const rec = recommend(m, reg);
      if (opts.json) {
        console.log(JSON.stringify(rec, null, 2));
      } else {
        console.log(`Rekomendacja dla ${m.project.name} (recommender ${rec.recommenderVersion}, rejestr ${rec.registryVersion})`);
        console.log(`Branża: ${rec.niche.label ?? (rec.niche.input === "unknown" ? "❓ do ustalenia" : rec.niche.input)}${rec.niche.resolved ? ` (${rec.niche.resolved})` : ""}`);
        if (rec.unsupported) {
          console.log(`\n✖ Branża „${rec.unsupported.label}” (${rec.unsupported.source}): ${rec.unsupported.reason}.`);
          console.log("  Generowanie sklepu dla tej branży jest zablokowane.");
        }
        printRanking("Platformy:", rec.platforms, rec.platform.id);
        printRanking("Presety szablonu:", rec.presets, rec.preset.id);
        console.log(`\nDecyzja: platforma ${rec.platform.id ?? "—"} (${rec.platform.decidedBy}), szablon ${rec.preset.template ?? "—"}/${rec.preset.id ?? "—"} (${rec.preset.decidedBy})`);
        const cs = selectCompliance(m, reg);
        console.log(`Zgodność: ${cs.profiles.map((p) => p.reason).join(" ") || "brak profili dla krajów sprzedaży."} Kategorie: ${cs.categories.map((c) => c.id).join(", ")}; reguł: ${cs.rules.length}.`);
        for (const w of rec.warnings) console.log(`⚠ ${w}`);
      }
      if (opts.apply) {
        if (rec.unsupported) throw new GenerateError(`Nie zapisuję decyzji: ${rec.unsupported.reason}.`);
        writeFileSync(userPath(file), stringifyManifest(applyRecommendation(m, rec)));
        console.log(`\n✔ Decyzje zapisane w ${file}`);
      }
      if (rec.unsupported) process.exit(2);
    } catch (e) {
      fail(e);
    }
  });

program
  .command("generate")
  .argument("<manifest>", "ścieżka do ecomm.manifest.yaml")
  .option("--out <dir>", `katalog sklepu (domyślnie ${DEFAULT_SHOPS_DIR}/shop-<slug>)`)
  .option("--force", "nadpisz pliki generowane w istniejącym sklepie (pliki użytkownika zostają)")
  .option("--dry-run", "pokaż plan i hashe bez zapisu")
  .description("manifest → repo sklepu (plan → render → write → lock)")
  .action((file: string, opts: { out?: string; force?: boolean; dryRun?: boolean }) => {
    try {
      const result = generateShop(parseYaml(readFileSync(userPath(file), "utf8")));
      const slug = result.ctx.manifest.project.slug;
      const out = opts.out ? userPath(opts.out) : join(DEFAULT_SHOPS_DIR, `shop-${slug}`);
      console.log(`Sklep ${slug}: platforma ${result.ctx.platform.id}, ${result.ctx.template.id}/${result.ctx.preset.id}, ${result.files.length} plików, manifest ${result.ctx.manifestHash.slice(0, 12)}`);
      if (opts.dryRun) {
        for (const f of result.files) console.log(`  ${f.sha256.slice(0, 12)}  ${f.owner === "user" ? "user     " : "generated"}  ${f.path}`);
        return;
      }
      const report = writeShop(result, out, { force: opts.force ?? false });
      console.log(`✔ Zapisano do ${out}: ${report.written.length} plików${report.keptUser.length ? `, pominięto ${report.keptUser.length} plików użytkownika` : ""}${report.removed.length ? `, usunięto ${report.removed.length} nieaktualnych` : ""}.`);
      console.log(`  Dalej: cd ${out} && pnpm install && pnpm dev   |   weryfikacja: pnpm ecomm verify ${out}`);
    } catch (e) {
      fail(e);
    }
  });

program
  .command("verify")
  .argument("<dir>", "katalog repo sklepu")
  .description("regeneracja z ecomm.manifest.yaml sklepu i porównanie plików generowanych (exit 1 przy różnicy)")
  .action((dir: string) => {
    try {
      const report = verifyShop(userPath(dir));
      if (report.ok) {
        console.log(`✔ Zgodne: ${report.checked} plików generowanych bez różnic.`);
        return;
      }
      console.error(`✖ Różnice (${report.problems.length}):`);
      for (const p of report.problems) console.error(`  ${p.kind.padEnd(16)} ${p.path}${p.detail ? ` — ${p.detail}` : ""}`);
      process.exit(1);
    } catch (e) {
      fail(e);
    }
  });

program
  .command("publish")
  .argument("<dir>", "katalog repo sklepu")
  .requiredOption("--github <owner>", "właściciel repo na GitHubie (konto lub organizacja)")
  .option("--public", "repo publiczne (domyślnie prywatne)")
  .option("--dry-run", "wypisz plan (komendy git/gh) bez wykonywania — jedyny dostępny tryb")
  .description("plan publikacji repo sklepu na GitHubie (FR-007-03, FR-012-12); niczego nie tworzy ani nie wypycha")
  .action((dir: string, opts: { github: string; public?: boolean; dryRun?: boolean }) => {
    try {
      const abs = userPath(dir);
      const m = loadManifest(join(abs, MANIFEST_FILE));
      const report = verifyShop(abs);
      const plan = publishPlan({
        dir: abs.replace(/\\/g, "/"),
        owner: opts.github,
        visibility: opts.public ? "public" : "private",
        slug: m.project.slug,
        name: m.project.name,
        manifestHash: hashManifest(m),
        ...(typeof m.project.startDate === "string" && m.project.startDate !== "unknown" ? { startDate: m.project.startDate } : {}),
        rootFiles: readdirSync(abs),
        verifyOk: report.ok,
      });
      console.log(`Plan publikacji ${plan.repo} (${opts.public ? "public" : "private"}) — tylko podgląd, nic nie zostało wykonane.`);
      for (const b of plan.blockers) console.error(`✖ ${b}`);
      for (const w of plan.warnings) console.log(`⚠ ${w}`);
      console.log("");
      for (const c of plan.commands) console.log(c.startsWith("#") ? c : `  ${c}`);
      if (!opts.dryRun) console.error("\n✖ Tworzenie repo i push nie są zaimplementowane: każde repo publikujesz ręcznie po potwierdzeniu (uruchom z --dry-run, przejrzyj i wykonaj komendy sam).");
      if (plan.blockers.length || !opts.dryRun) process.exit(1);
    } catch (e) {
      fail(e);
    }
  });

program
  .command("schema")
  .option("--out <file>", "zapisz do pliku (np. manifest.schema.json)")
  .description("eksport JSON Schema manifestu")
  .action((opts: { out?: string }) => {
    const text = manifestJsonSchemaText();
    if (opts.out) {
      writeFileSync(isAbsolute(opts.out) ? opts.out : join(FACTORY_ROOT, opts.out), text);
      console.log(`✔ Zapisano ${opts.out}`);
    } else process.stdout.write(text);
  });

program
  .command("registry-check")
  .description("walidacja rejestru (schematy i referencje)")
  .action(() => {
    try {
      const reg = loadRegistry(DEFAULT_REGISTRY_DIR);
      console.log(`✔ Rejestr ${reg.registryVersion}: ${reg.platforms.length} platformy, ${reg.modules.length} modułów, ${reg.templates.reduce((n, t) => n + t.presets.length, 0)} presetów, ${reg.rules.platform.length + reg.rules.preset.length} reguł.`);
      console.log(`  zgodność: ${reg.compliance.profiles.map((p) => `${p.id} (${p.rules.length} reguł)`).join(", ") || "brak profili"}; każda reguła ma legalRef w docs/reference/compliance-us-eu.md.`);
    } catch (e) {
      fail(e);
    }
  });

registerComplianceCheck(program, userPath, fail);

program.parse();
