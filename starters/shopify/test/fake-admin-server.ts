/**
 * Runs the fake Admin API over HTTP for end-to-end checks of the scripts (not shipped to shops):
 *   node --experimental-strip-types test/fake-admin-server.ts [port] [--market-driven] [--country PL --currency PLN] [--dump calls.json]
 * then in another shell:
 *   SHOPIFY_STORE_DOMAIN=fake-store.myshopify.com SHOPIFY_ADMIN_ACCESS_TOKEN=shpat_fake \
 *   SHOPIFY_ADMIN_API_URL=http://127.0.0.1:<port>/admin/api/2026-10/graphql.json npm run provision
 * State lives in memory for the life of the process. With --dump the served operations (with variables) are written
 * to that file every second and on exit, for validating the variables against the real schema.
 */
import { writeFileSync } from "node:fs";
import { FakeShopifyAdmin } from "./fake-admin.ts";

const argv = process.argv.slice(2);
const opt = (n: string) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : undefined);
const port = Number(argv.find((a) => /^\d+$/.test(a)) ?? 4589);
const fake = new FakeShopifyAdmin({
  marketDrivenShipping: argv.includes("--market-driven"),
  country: opt("country") ?? "US",
  currency: opt("currency") ?? "USD",
  throttleFirst: Number(opt("throttle-first") ?? 0),
});
const { url } = await fake.listen(port);
console.log(`fake Shopify Admin API listening: ${url}`);
const dump = () => {
  const file = opt("dump");
  if (file) writeFileSync(file, JSON.stringify(fake.calls, null, 2));
};
setInterval(dump, 1000).unref();
const stop = () => {
  dump();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
