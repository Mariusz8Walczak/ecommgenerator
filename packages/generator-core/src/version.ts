/** Generator semver (docs/02-determinism.md): MINOR for any output change of an existing manifest. */
export const GENERATOR_VERSION = "0.6.1";
export const LOCK_FILE = "ecomm.lock.json";
export const MANIFEST_FILE = "ecomm.manifest.yaml";
/** Platforms with a real adapter; the rest run the storefront on the mock catalogue. */
export const IMPLEMENTED_ADAPTERS = ["shopify", "woocommerce"] as const;
export function adapterFor(platformId: string): { id: string; version: string } {
  return { id: (IMPLEMENTED_ADAPTERS as readonly string[]).includes(platformId) ? platformId : "mock", version: GENERATOR_VERSION };
}
