import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["packages/**/*.test.ts", "packages/**/*.test.tsx", "templates/**/*.test.tsx", "templates/**/*.test.ts", "apps/**/*.test.ts", "starters/medusa/test/**/*.test.ts", "starters/shopify/test/**/*.test.ts"],
    exclude: ["**/node_modules/**", "**/build/**", "tmp/**"],
    environment: "happy-dom",
    css: { modules: { classNameStrategy: "non-scoped" } },
    testTimeout: 30000,
  },
});
