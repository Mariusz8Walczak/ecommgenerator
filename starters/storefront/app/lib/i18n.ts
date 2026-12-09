import { createTranslator, getPreset } from "@ecomm/template-atelier";
import { shopConfig } from "./shop.config";

/** The preset with shopper-facing copy in the shop language (shopConfig.locale). */
export const preset = getPreset(shopConfig.preset, shopConfig.locale);

/** Translator for code outside <StorefrontProvider> (meta titles, server errors): same catalogue and preset copy. */
export const t = createTranslator(shopConfig.locale, preset.messages);
