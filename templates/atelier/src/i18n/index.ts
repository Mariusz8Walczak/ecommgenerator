import { pl, type MessageKey, type Messages } from "./pl.js";

export type { MessageKey, Messages };

const catalogs: Record<string, Messages> = { pl };

export function createTranslator(locale: string, overrides: Partial<Messages> = {}) {
  const base = catalogs[locale.split("-")[0] ?? "pl"] ?? pl;
  const messages = { ...base, ...overrides };
  return function t(key: MessageKey, vars: Record<string, string | number> = {}): string {
    return messages[key].replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`));
  };
}

export type Translate = ReturnType<typeof createTranslator>;
