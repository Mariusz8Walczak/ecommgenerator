import { Module } from "@medusajs/framework/utils"
import EcommPriceHistoryService from "./service"

export const ECOMM_PRICE_HISTORY_MODULE = "ecommPriceHistory"

export default Module(ECOMM_PRICE_HISTORY_MODULE, {
  service: EcommPriceHistoryService,
})
