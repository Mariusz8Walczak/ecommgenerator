# WooCommerce: kontrakt `extensions.ecomm` między mu-pluginem a klientem

Klient storefrontu (`packages/commerce-clients/woocommerce`) czyta dane spoza Store API z przestrzeni `extensions.ecomm`, którą wystawia mu-plugin `starters/woocommerce/mu-plugins/ecomm-headless.php`. Pełna specyfikacja pól, mapowanie endpointów i luki: `packages/commerce-clients/woocommerce/README.md` (sekcje „Kontrakt extensions.ecomm” i „Konta klientów”).

## Stan na WooCommerce 11.3.1 (zweryfikowane na żywym sklepie)

| Endpoint | Pole | Typ (kwoty w jednostkach `currency_minor_unit`) |
|---|---|---|
| product, variation | `lowest_price_30d` | `string \| null` — Omnibus, tylko przy promocji |
| product, variation | `deposit` | `string \| null` — kaucja za sztukę |
| cart | `deposits_total` | `string` — suma kaucji; równocześnie opłata „Kaucja za opakowania” wliczona w `totals.total_price` |

## Do dodania w mu-pluginie (klient już je czyta, jeśli są)
- product: `unit_price`, `lead_time_days`, `badges`, `specs`, `subtitle`, `swatches`,
- cart item: `product_id`, `product_slug` (rodzic wariantu),
- cart: `free_shipping_threshold`, `shipping_rates` (`requires_pickup_point`, `eta_days`), `payment_methods` (`label`, `kind`), `pickup_point_id`,
- zapis: callback `POST /cart/extensions` (namespace `ecomm`, `pickup_point_id`) oraz schemat checkoutu dla `extensions.ecomm = {consents, pickup_point_id?, invoice?}` z zapisem do meta zamówienia,
- konto: trasa wydająca token (login), rejestracja poza checkoutem, „moje zamówienia” dla zalogowanego klienta.

Zmiana kształtu któregokolwiek pola = zmiana w `mapping.ts` klienta + aktualizacja fałszywego Store API (`test/fake-store-api.ts`) i testów kontraktowych.
