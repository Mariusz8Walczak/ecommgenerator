<?php
/**
 * Applies config/store.json to WooCommerce. Idempotent: compares before writing.
 * Run: wp eval-file apply-store-config.php /ecomm/config/store.json /ecomm/config/shipping.json
 * store.json is generated from the manifest; shipping.json (zones, methods, costs) belongs to the shop team.
 */
$file = $args[0] ?? '/ecomm/config/store.json';
$cfg = json_decode(file_get_contents($file), true, 512, JSON_THROW_ON_ERROR);
$shippingFile = $args[1] ?? '/ecomm/config/shipping.json';
$cfg['shippingZones'] = file_exists($shippingFile)
    ? (json_decode(file_get_contents($shippingFile), true, 512, JSON_THROW_ON_ERROR)['shippingZones'] ?? [])
    : [];

function ecomm_set_option(string $name, $value): void {
    if (get_option($name) !== $value) {
        update_option($name, $value);
        WP_CLI::log("set $name");
    }
}

// General
ecomm_set_option('woocommerce_currency', $cfg['currency']);
ecomm_set_option('woocommerce_default_country', $cfg['baseCountry']);
ecomm_set_option('woocommerce_allowed_countries', 'specific');
ecomm_set_option('woocommerce_specific_allowed_countries', $cfg['sellingCountries']);
ecomm_set_option('woocommerce_ship_to_countries', '');
ecomm_set_option('woocommerce_calc_taxes', 'yes');
ecomm_set_option('woocommerce_prices_include_tax', $cfg['pricesIncludeTax'] ? 'yes' : 'no');
ecomm_set_option('woocommerce_tax_display_shop', 'incl');
ecomm_set_option('woocommerce_tax_display_cart', 'incl');
ecomm_set_option('woocommerce_price_decimal_sep', ',');
ecomm_set_option('woocommerce_price_thousand_sep', ' ');
ecomm_set_option('woocommerce_currency_pos', 'right_space');
ecomm_set_option('woocommerce_enable_guest_checkout', 'yes');
ecomm_set_option('woocommerce_coming_soon', 'no');
// HPOS for new shops
ecomm_set_option('woocommerce_custom_orders_table_enabled', 'yes');

// Tax classes + rates (match by country+class+rate)
foreach ($cfg['taxRates'] as $r) {
    if ($r['class'] !== '' && !in_array($r['class'], WC_Tax::get_tax_class_slugs(), true)) {
        WC_Tax::create_tax_class($r['name'], $r['class']);
        WP_CLI::log("tax class {$r['class']}");
    }
    $existing = WC_Tax::find_rates(['country' => $r['country'], 'tax_class' => $r['class']]);
    $found = false;
    foreach ($existing as $e) { if ((float) $e['rate'] === (float) $r['rate']) { $found = true; } }
    if (!$found) {
        WC_Tax::_insert_tax_rate([
            'tax_rate_country' => $r['country'], 'tax_rate' => $r['rate'], 'tax_rate_name' => $r['name'],
            'tax_rate_priority' => 1, 'tax_rate_compound' => 0, 'tax_rate_shipping' => $r['class'] === '' ? 1 : 0,
            'tax_rate_order' => 0, 'tax_rate_class' => $r['class'],
        ]);
        WP_CLI::log("tax rate {$r['name']}");
    }
}

// Shipping zones (match by name)
$pickupRates = [];
foreach ($cfg['shippingZones'] as $z) {
    $zone = null;
    foreach (WC_Shipping_Zones::get_zones() as $data) {
        if ($data['zone_name'] === $z['name']) { $zone = new WC_Shipping_Zone($data['id']); }
    }
    if (!$zone) {
        $zone = new WC_Shipping_Zone();
        $zone->set_zone_name($z['name']);
        foreach ($z['countries'] as $c) { $zone->add_location($c, 'country'); }
        $zone->save();
        WP_CLI::log("zone {$z['name']}");
    }
    $methods = $z['methods'];
    if (!empty($z['freeShippingFrom'])) {
        $methods[] = ['type' => 'free_shipping', 'title' => 'Darmowa dostawa', 'min_amount' => $z['freeShippingFrom']];
    }
    // A zone may hold the same type twice (e.g. flat_rate "Kurier" and flat_rate "Paczkomat InPost"): match type + title.
    // Renaming a method in shipping.json therefore adds a new one - remove the old one in WP admin.
    $instances = function () use ($zone): array {
        $out = [];
        foreach ($zone->get_shipping_methods() as $sm) { $out["{$sm->id}|{$sm->get_instance_option('title')}"] = (int) $sm->instance_id; }
        return $out;
    };
    $present = $instances();
    foreach ($methods as $m) {
        if (isset($present["{$m['type']}|{$m['title']}"])) { continue; }
        $instanceId = $zone->add_shipping_method($m['type']);
        $optKey = "woocommerce_{$m['type']}_{$instanceId}_settings";
        $settings = ['title' => $m['title'], 'enabled' => 'yes'];
        if (isset($m['cost'])) { $settings['cost'] = $m['cost']; $settings['tax_status'] = 'taxable'; }
        if (isset($m['min_amount'])) { $settings['requires'] = 'min_amount'; $settings['min_amount'] = $m['min_amount']; }
        update_option($optKey, $settings);
        WP_CLI::log("shipping {$m['type']} in {$z['name']}");
    }
    // Rates that need a pickup point (shipping.json "pickupPoint": "inpost") -> read by mu-plugin ecomm-inpost.php.
    $present = $instances();
    foreach ($methods as $m) {
        if (!empty($m['pickupPoint']) && isset($present["{$m['type']}|{$m['title']}"])) {
            $pickupRates["{$m['type']}:{$present["{$m['type']}|{$m['title']}"]}"] = $m['pickupPoint'];
        }
    }
}
ksort($pickupRates);
ecomm_set_option('ecomm_pickup_rates', $pickupRates);
// InPost plugin labels for orders on our flat_rate locker method: its metabox is shown for every order only with this
// option (checked in inpost-for-woocommerce 2.0.2). The locker is in _parcel_machine_id (mu-plugin ecomm-inpost.php).
require_once ABSPATH . 'wp-admin/includes/plugin.php';
if ($pickupRates && is_plugin_active('inpost-for-woocommerce/woocommerce-inpost.php')) {
    ecomm_set_option('easypack_enable_metabox_for_all_orders', 'yes');
}

// Legal pages (by slug)
foreach ($cfg['pages'] as $p) {
    if (!get_page_by_path($p['slug'])) {
        wp_insert_post(['post_type' => 'page', 'post_status' => 'publish', 'post_name' => $p['slug'], 'post_title' => $p['title'], 'post_content' => 'Treść do uzupełnienia.']);
        WP_CLI::log("page {$p['slug']}");
    }
}
$terms = get_page_by_path('regulamin');
if ($terms) { ecomm_set_option('woocommerce_terms_page_id', (string) $terms->ID); }
$privacy = get_page_by_path('polityka-prywatnosci');
if ($privacy) { ecomm_set_option('wp_page_for_privacy_policy', (string) $privacy->ID); }

// Gateways enabled by modules (store.json "payments"): native ones and our mu-plugin gateways (ecomm_p24 / ecomm_payu are
// offered at checkout only when their P24_* / PAYU_* credentials are set). Plugin gateways are configured by their modules.
foreach (($cfg['payments'] ?? ['bacs']) as $gateway) {
    $key = "woocommerce_{$gateway}_settings";
    $settings = get_option($key, []);
    if (($settings['enabled'] ?? 'no') !== 'yes') {
        $titles = ['bacs' => 'Przelew tradycyjny', 'cod' => 'Płatność przy odbiorze', 'ecomm_p24' => 'Przelewy24', 'ecomm_payu' => 'PayU'];
        update_option($key, array_merge(is_array($settings) ? $settings : [], ['enabled' => 'yes', 'title' => $titles[$gateway] ?? $gateway]));
        WP_CLI::log("payment $gateway");
    }
}
WP_CLI::success('store config applied');
