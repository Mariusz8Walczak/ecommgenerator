import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const compareStrings = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export function sha256(buf: Buffer | string): string {
  return createHash("sha256").update(buf).digest("hex");
}

const EXCLUDED_DIRS = new Set([".react-router", ".turbo", "build", "coverage", "dist", "node_modules"]);
const EXCLUDED_FILES = new Set([".DS_Store", "Thumbs.db", "tsconfig.tsbuildinfo"]);
const TEST_FILE = /\.(test|spec)\.[cm]?[jt]sx?$/;

/** Files under `root` as posix relative paths, sorted by code units (never readdir order). */
export function listFiles(root: string, skip: (rel: string) => boolean = () => false): string[] {
  const out: string[] = [];
  const walk = (rel: string) => {
    const entries = readdirSync(rel ? join(root, rel) : root, { withFileTypes: true });
    for (const e of entries) {
      const child = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) {
        if (!EXCLUDED_DIRS.has(e.name) && !skip(child)) walk(child);
      } else if (e.isFile()) {
        // Playwright e2e specs ship with the shop (its CI runs them); unit tests stay in the factory.
        const shippedSpec = child.startsWith("tests/e2e/") || child.includes("/tests/e2e/");
        if (!EXCLUDED_FILES.has(e.name) && (shippedSpec || !TEST_FILE.test(e.name)) && !skip(child)) out.push(child);
      }
    }
  };
  walk("");
  return out.sort(compareStrings);
}

/** Text: UTF-8 without BOM, LF line endings. Binary (contains NUL): unchanged. */
export function normalizeContent(buf: Buffer): Buffer {
  if (buf.includes(0)) return buf;
  let text = buf.toString("utf8");
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  return Buffer.from(text.replace(/\r\n?/g, "\n"), "utf8");
}

export function readNormalized(abs: string): Buffer {
  return normalizeContent(readFileSync(abs));
}

/** Generated text: LF, exactly one trailing newline. */
export function text(s: string): Buffer {
  return Buffer.from(`${s.replace(/\r\n?/g, "\n").trimEnd()}\n`, "utf8");
}
