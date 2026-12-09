import { reactRouter } from "@react-router/dev/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [reactRouter()],
  ssr: { noExternal: ["@ecomm/storefront-kit", "@ecomm/template-atelier"] },
  // Factory starter only: choose which demo shop/preset to preview. Generated shops have a fixed config.
  define: { "process.env.STOREFRONT_PRESET": JSON.stringify(process.env.STOREFRONT_PRESET ?? "") },
});
