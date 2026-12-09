import { MedusaService } from "@medusajs/framework/utils"
import PriceSnapshot from "./models/price-snapshot"

class EcommPriceHistoryService extends MedusaService({ PriceSnapshot }) {}

export default EcommPriceHistoryService
