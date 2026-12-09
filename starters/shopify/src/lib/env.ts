import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** backend/ directory of the shop (this file lives in backend/src/lib). */
export const BACKEND_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

/**
 * Loads `<shop>/.env` and then `backend/.env` (later files do not override variables that are already set,
 * real environment variables always win). Secrets never live in tracked files - only in these .env files.
 */
export function loadEnv(): void {
  for (const file of [join(BACKEND_DIR, ".env"), join(BACKEND_DIR, "..", ".env")]) {
    if (existsSync(file)) process.loadEnvFile(file);
  }
}

export function flag(argv: string[], name: string): boolean {
  return argv.includes(`--${name}`);
}

export function option(argv: string[], name: string): string | undefined {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : undefined;
}
